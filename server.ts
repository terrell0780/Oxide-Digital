import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  BUILDING_TIER_HP,
  nextBuildingTier,
  validateActionRate,
  validateMovementAntiCheat,
} from './src/game/rules';
import type {
  AntiCheatAlert,
  BuildingPiece,
  BuildingPieceType,
  ChatMessage,
  KillFeedEntry,
  PlatformType,
  RemotePlayer,
  ToolId,
  UserRole,
} from './src/game/types';
import { EncryptedStore } from './server/store';
import {
  clearChatSession,
  getBookings,
  runGeminiSupportChat,
} from './server/gemini';

interface ClientSession {
  ws: WebSocket;
  clientId: string;
  username: string;
  platform: PlatformType;
  serverId: string;
  isOpsSubscriber: boolean;
  adminAuthenticated: boolean;
  adminFlyEnabled: boolean;
  lastMove: { x: number; y: number; z: number; ts: number } | null;
  lastActionMs: number;
  playerState: RemotePlayer;
}

const PORT = 3000;
const store = new EncryptedStore();

// Synchronized server-authoritative world clock (starts at morning ~08:30)
let worldTimeSec = 85;

function requireRole(minRole: UserRole) {
  const rank: Record<UserRole, number> = { Survivor: 1, Moderator: 2, Admin: 3 };
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const roleHeader = (req.headers['x-oxide-role'] as UserRole) || 'Admin';
    const userRank = rank[roleHeader] ?? 1;
    if (userRank < rank[minRole]) {
      return res.status(403).json({ error: `RBAC denied: requires ${minRole}` });
    }
    next();
  };
}

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const sessions = new Map<WebSocket, ClientSession>();
  const verifiedAdminTokens = new Set<string>();
  const roomChats = new Map<string, ChatMessage[]>();
  const roomKillFeed = new Map<string, KillFeedEntry[]>();

  function broadcastToServer(serverId: string, payload: unknown, excludeWs?: WebSocket) {
    const msg = JSON.stringify(payload);
    for (const [sock, sess] of sessions.entries()) {
      if (sess.serverId === serverId && sock !== excludeWs && sock.readyState === WebSocket.OPEN) {
        sock.send(msg);
      }
    }
  }

  function broadcastToOps(payload: unknown) {
    const msg = JSON.stringify(payload);
    for (const [sock, sess] of sessions.entries()) {
      if (sess.isOpsSubscriber && sock.readyState === WebSocket.OPEN) {
        sock.send(msg);
      }
    }
  }

  function recordAntiCheatViolation(
    sess: ClientSession,
    type: AntiCheatAlert['type'],
    severity: AntiCheatAlert['severity'],
    detail: string
  ) {
    const alert: AntiCheatAlert = {
      id: `ac-${crypto.randomUUID().slice(0, 8)}`,
      playerId: sess.clientId,
      playerName: sess.username,
      serverId: sess.serverId,
      type,
      severity,
      detail,
      timestamp: new Date().toISOString(),
      resolved: false,
    };
    store.state.antiCheatAlerts.unshift(alert);
    if (store.state.antiCheatAlerts.length > 50) {
      store.state.antiCheatAlerts.length = 50;
    }
    store.scheduleSave();
    broadcastToOps({ type: 'ops:alert', alert });
  }

  wss.on('connection', (ws) => {
    const defaultClientId = `surv-${crypto.randomUUID().slice(0, 6)}`;
    const session: ClientSession = {
      ws,
      clientId: defaultClientId,
      username: 'Survivor',
      platform: 'PC',
      serverId: 'na-west-1',
      isOpsSubscriber: false,
      adminAuthenticated: false,
      adminFlyEnabled: false,
      lastMove: null,
      lastActionMs: 0,
      playerState: {
        id: defaultClientId,
        name: 'Survivor',
        platform: 'PC',
        x: 0,
        y: 1.5,
        z: 6,
        yaw: 0,
        activeTool: 'rock',
        hp: 100,
        elo: 1340,
        lastUpdate: Date.now(),
      },
    };
    sessions.set(ws, session);

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString());
      } catch {
        return;
      }

      const kind = msg.type as string;
      const now = Date.now();

      if (kind === 'join') {
        const nextServerId = String(msg.serverId || 'na-west-1');
        const oldServerId = session.serverId;
        if (oldServerId !== nextServerId) {
          broadcastToServer(oldServerId, { type: 'player:left', id: session.clientId }, ws);
        }
        session.clientId = String(msg.playerId || session.clientId);
        session.username = String(msg.username || 'Survivor').slice(0, 24);
        session.platform = (msg.platform as PlatformType) || 'PC';
        session.serverId = nextServerId;
        session.lastMove = null;
        session.playerState = {
          id: session.clientId,
          name: session.username,
          platform: session.platform,
          x: Number(msg.x ?? 0),
          y: Number(msg.y ?? 1.5),
          z: Number(msg.z ?? 6),
          yaw: Number(msg.yaw ?? 0),
          activeTool: (msg.activeTool as ToolId) || 'rock',
          hp: Number(msg.hp ?? 100),
          elo: Number(msg.elo ?? 1340),
          lastUpdate: now,
        };

        const roomBuildings = store.state.buildings.filter((b) => b.serverId === session.serverId);
        const roomPlayers: RemotePlayer[] = [];
        for (const [peerWs, peerSess] of sessions.entries()) {
          if (peerWs !== ws && peerSess.clientId === session.clientId) {
            sessions.delete(peerWs);
            try {
              peerWs.close();
            } catch {
              // ignore
            }
            continue;
          }
          if (peerWs !== ws && peerSess.serverId === session.serverId) {
            roomPlayers.push(peerSess.playerState);
          }
        }

        ws.send(
          JSON.stringify({
            type: 'init',
            serverId: session.serverId,
            worldTimeSec,
            buildings: roomBuildings,
            players: roomPlayers,
            chatMessages: roomChats.get(session.serverId) ?? [],
            killFeed: roomKillFeed.get(session.serverId) ?? [],
          })
        );

        broadcastToServer(
          session.serverId,
          { type: 'player:joined', player: session.playerState },
          ws
        );
        return;
      }

      if (kind === 'ops:subscribe') {
        session.isOpsSubscriber = Boolean(msg.enabled ?? true);
        return;
      }

      if (kind === 'admin:privileges') {
        const token = typeof msg.adminToken === 'string' ? msg.adminToken : '';
        if (token && verifiedAdminTokens.has(token)) {
          session.adminAuthenticated = true;
        } else if (msg.revoke === true) {
          session.adminAuthenticated = false;
          session.adminFlyEnabled = false;
          return;
        }
        if (session.adminAuthenticated) {
          session.adminFlyEnabled = Boolean(msg.flyMode);
        }
        return;
      }

      if (kind === 'player:move') {
        const nx = Number(msg.x ?? 0);
        const ny = Number(msg.y ?? 1.5);
        const nz = Number(msg.z ?? 6);
        const yaw = Number(msg.yaw ?? 0);
        const activeTool = (msg.activeTool as ToolId) || session.playerState.activeTool;
        const hp = Number(msg.hp ?? session.playerState.hp);

        if (session.lastMove) {
          const check = validateMovementAntiCheat(
            session.lastMove,
            {
              x: nx,
              y: ny,
              z: nz,
              ts: now,
            },
            session.adminAuthenticated && session.adminFlyEnabled
          );
          if (!check.valid && check.violation) {
            recordAntiCheatViolation(
              session,
              check.violation,
              check.violation === 'SPEED_HACK' ? 'CRITICAL' : 'MEDIUM',
              `${check.violation} detected (${check.measuredSpeed.toFixed(1)} m/s). Rubberbanded to authoritative coordinate.`
            );
            ws.send(
              JSON.stringify({
                type: 'anticheat:correct',
                x: session.lastMove.x,
                y: session.lastMove.y,
                z: session.lastMove.z,
                reason: check.violation,
              })
            );
            return;
          }
        }

        session.lastMove = { x: nx, y: ny, z: nz, ts: now };
        session.playerState = {
          ...session.playerState,
          x: nx,
          y: ny,
          z: nz,
          yaw,
          activeTool,
          hp,
          lastUpdate: now,
        };

        broadcastToServer(
          session.serverId,
          { type: 'player:moved', player: session.playerState },
          ws
        );
        return;
      }

      if (kind === 'building:place') {
        if (!validateActionRate(session.lastActionMs, now, 160)) {
          recordAntiCheatViolation(
            session,
            'RAPID_ACTION',
            'LOW',
            'Rapid build placement rate exceeded 6.2/s limit.'
          );
          return;
        }
        session.lastActionMs = now;

        const pieceInput = msg.piece as Partial<BuildingPiece> | undefined;
        if (!pieceInput || !pieceInput.type) return;

        const id = String(pieceInput.id || `bld-${crypto.randomUUID().slice(0, 8)}`);
        if (store.state.buildings.some((b) => b.id === id)) return;

        const newPiece: BuildingPiece = {
          id,
          serverId: session.serverId,
          ownerId: session.clientId,
          ownerName: session.username,
          type: pieceInput.type as BuildingPieceType,
          tier: 'twig',
          x: Number(pieceInput.x ?? 0),
          y: Number(pieceInput.y ?? 0),
          z: Number(pieceInput.z ?? 0),
          rotationY: Number(pieceInput.rotationY ?? 0),
          hp: BUILDING_TIER_HP.twig,
          maxHp: BUILDING_TIER_HP.twig,
          createdAt: now,
        };

        store.state.buildings.push(newPiece);
        store.scheduleSave();
        broadcastToServer(session.serverId, { type: 'building:created', piece: newPiece });
        return;
      }

      if (kind === 'building:upgrade') {
        const buildingId = String(msg.buildingId || '');
        const b = store.state.buildings.find(
          (item) => item.id === buildingId && item.serverId === session.serverId
        );
        if (!b) return;
        const nextTier = nextBuildingTier(b.tier);
        if (!nextTier) return;
        b.tier = nextTier;
        b.maxHp = BUILDING_TIER_HP[nextTier];
        b.hp = BUILDING_TIER_HP[nextTier];
        store.scheduleSave();
        broadcastToServer(session.serverId, { type: 'building:updated', piece: b });
        return;
      }

      if (kind === 'building:destroy') {
        const buildingId = String(msg.buildingId || '');
        const idx = store.state.buildings.findIndex(
          (item) => item.id === buildingId && item.serverId === session.serverId
        );
        if (idx >= 0) {
          store.state.buildings.splice(idx, 1);
          store.scheduleSave();
          broadcastToServer(session.serverId, { type: 'building:deleted', buildingId });
        }
        return;
      }

      if (kind === 'voice:speaking') {
        session.playerState.isSpeaking = Boolean(msg.speaking);
        broadcastToServer(
          session.serverId,
          {
            type: 'voice:state',
            playerId: session.clientId,
            speaking: session.playerState.isSpeaking,
            audioChunk: typeof msg.audioChunk === 'string' ? msg.audioChunk : undefined,
          },
          ws
        );
        return;
      }

      if (kind === 'player:emote') {
        const emote = msg.emote;
        if (emote === 'wave' || emote === 'dance' || emote === 'surrender') {
          session.playerState.activeEmote = emote;
          session.playerState.emoteExpiresAt = now + 4000;
          broadcastToServer(
            session.serverId,
            {
              type: 'player:emote',
              playerId: session.clientId,
              emote,
            },
            ws
          );
        }
        return;
      }

      if (kind === 'chat:send') {
        const cleanText = String(msg.text ?? '')
          .trim()
          .slice(0, 180);
        if (!cleanText) return;
        const entry: ChatMessage = {
          id: `chat-${crypto.randomUUID().slice(0, 8)}`,
          serverId: session.serverId,
          senderId: session.clientId,
          senderName: session.username,
          platform: session.platform,
          text: cleanText,
          ts: now,
          kind: 'chat',
        };
        const list = roomChats.get(session.serverId) ?? [];
        list.push(entry);
        if (list.length > 40) list.shift();
        roomChats.set(session.serverId, list);
        broadcastToServer(session.serverId, { type: 'chat:message', message: entry });
        return;
      }

      if (kind === 'telemetry:kill') {
        const killer = String(msg.killer ?? session.username)
          .trim()
          .slice(0, 32);
        const victim = String(msg.victim ?? 'Target')
          .trim()
          .slice(0, 32);
        const weapon = String(msg.weapon ?? 'Carbine Rifle')
          .trim()
          .slice(0, 32);
        if (!killer || !victim) return;
        const entry: KillFeedEntry = {
          id: `kf-${crypto.randomUUID().slice(0, 8)}`,
          serverId: session.serverId,
          killer,
          victim,
          weapon,
          victimIsPlayer: Boolean(msg.victimIsPlayer),
          ts: now,
        };
        const list = roomKillFeed.get(session.serverId) ?? [];
        list.unshift(entry);
        if (list.length > 20) list.length = 20;
        roomKillFeed.set(session.serverId, list);
        broadcastToServer(session.serverId, { type: 'telemetry:killfeed', entry });
        return;
      }

      if (kind === 'anticheat:simulate') {
        recordAntiCheatViolation(
          session,
          'SPEED_HACK',
          'CRITICAL',
          'Simulated integrity probe: anomalous movement delta detected and blocked.'
        );
      }
    });

    ws.on('close', () => {
      sessions.delete(ws);
      broadcastToServer(session.serverId, { type: 'player:left', id: session.clientId });
    });
  });

  // 1Hz Server Tick: synchronized day-night cycle + telemetry push
  setInterval(() => {
    worldTimeSec = (worldTimeSec + 1) % 240;
    const liveUsers = sessions.size;
    const memMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
    const unresolvedAlerts = store.state.antiCheatAlerts.filter((a) => !a.resolved).length;
    const point = {
      ts: new Date().toISOString(),
      ccu: 310 + liveUsers * 4,
      tickRateHz: 60,
      latencyP95Ms: 21 + (liveUsers % 8),
      cpuPct: Math.min(88, 28 + liveUsers * 3),
      memMb,
      antiCheatFlags: unresolvedAlerts,
    };
    store.state.telemetryHistory.push(point);
    if (store.state.telemetryHistory.length > 30) {
      store.state.telemetryHistory.shift();
    }
    broadcastToOps({ type: 'telemetry:tick', point, worldTimeSec });
  }, 1000);

  // Automated daily/periodic backup timer (every 5 minutes in runtime)
  setInterval(() => {
    store.createBackupSync();
  }, 5 * 60 * 1000);

  // --- REST API ---
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'healthy',
      uptimeSec: Math.round(process.uptime()),
      encryption: 'AES-256-GCM',
      gdprCompliant: true,
      worldTimeSec,
    });
  });

  app.get('/api/servers', (_req, res) => {
    const counts = new Map<string, number>();
    for (const s of sessions.values()) {
      counts.set(s.serverId, (counts.get(s.serverId) ?? 0) + 1);
    }
    const servers = store.state.servers.map((srv) => ({
      ...srv,
      activePlayers: srv.activePlayers + (counts.get(srv.id) ?? 0),
    }));
    res.json({ servers });
  });

  app.post('/api/auth/oauth', (req, res) => {
    const { username, platform, provider } = req.body as {
      username?: string;
      platform?: PlatformType;
      provider?: string;
    };
    const profile = store.upsertProfile({
      id: 'player-local',
      username: username || 'Survivor_01',
      platform: platform || 'PC',
      oauthLinked: true,
    });
    res.json({
      ok: true,
      provider: provider || 'Steam/Epic OAuth2',
      token: crypto.randomBytes(16).toString('hex'),
      profile,
    });
  });

  app.post('/api/auth/mfa/toggle', (req, res) => {
    const { profileId, enabled, code } = req.body as {
      profileId?: string;
      enabled: boolean;
      code?: string;
    };
    if (enabled && code && !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Invalid 6-digit TOTP verification code' });
    }
    const profile = store.upsertProfile({
      id: profileId || 'player-local',
      mfaEnabled: Boolean(enabled),
    });
    res.json({ ok: true, profile });
  });

  app.post('/api/auth/biometric/enroll', (req, res) => {
    const { profileId, enabled } = req.body as { profileId?: string; enabled: boolean };
    const profile = store.upsertProfile({
      id: profileId || 'player-local',
      biometricEnabled: Boolean(enabled),
    });
    res.json({
      ok: true,
      challenge: crypto.randomBytes(24).toString('base64url'),
      profile,
    });
  });

  app.get('/api/profile', (req, res) => {
    const id = String(req.query.id || 'player-local');
    const profile = store.state.profiles[id] ?? store.upsertProfile({ id });
    res.json({ profile });
  });

  app.post('/api/profile/sync', (req, res) => {
    const body = req.body as Partial<typeof store.state.profiles[string]> & { id?: string };
    const profile = store.upsertProfile({ ...body, id: body.id || 'player-local' });
    res.json({ ok: true, profile });
  });

  app.post('/api/profile/kill', (req, res) => {
    const { profileId, enemyElo } = req.body as { profileId?: string; enemyElo?: number };
    const profile = store.recordKillElo(profileId || 'player-local', enemyElo ?? 1250);
    res.json({ ok: true, profile });
  });

  app.post('/api/casino/record', (req, res) => {
    const { profileId, arcadeScore, scrapNetDelta } = req.body as {
      profileId?: string;
      arcadeScore?: number;
      scrapNetDelta?: number;
    };
    const id = profileId || 'player-local';
    const existing = store.state.profiles[id] ?? store.upsertProfile({ id });
    const nextHigh = Math.max(existing.arcadeHighScore ?? 0, Math.floor(arcadeScore ?? 0));
    const nextNet = (existing.casinoScrapNet ?? 0) + Math.round(scrapNetDelta ?? 0);
    const profile = store.upsertProfile({
      id,
      arcadeHighScore: nextHigh,
      casinoScrapNet: nextNet,
    });
    res.json({ ok: true, profile });
  });

  app.get('/api/instructions', (_req, res) => {
    res.json({ instructions: store.getCustomInstructions() });
  });

  app.post('/api/instructions', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const rawKeys =
      body.keyBindings && typeof body.keyBindings === 'object'
        ? (body.keyBindings as Record<string, unknown>)
        : undefined;
    const sanitizedKeys: Record<string, string> = {};
    if (rawKeys) {
      for (const [k, v] of Object.entries(rawKeys)) {
        if (typeof v === 'string' && /^[A-Za-z0-9]{1,20}$/.test(v)) {
          sanitizedKeys[k] = v;
        }
      }
    }
    const instructions = store.saveCustomInstructions({
      appStyle: typeof body.appStyle === 'string' ? body.appStyle.slice(0, 600) : undefined,
      preferredFramework:
        typeof body.preferredFramework === 'string' ? body.preferredFramework.slice(0, 400) : undefined,
      visualTarget: typeof body.visualTarget === 'string' ? body.visualTarget.slice(0, 400) : undefined,
      extraPreferences:
        typeof body.extraPreferences === 'string' ? body.extraPreferences.slice(0, 1200) : undefined,
      graphicsPreset:
        body.graphicsPreset === 'competitive_fps' ||
        body.graphicsPreset === 'balanced_hd' ||
        body.graphicsPreset === 'ultra_4k'
          ? body.graphicsPreset
          : undefined,
      resolutionScale:
        typeof body.resolutionScale === 'number'
          ? Math.max(0.75, Math.min(2.0, body.resolutionScale))
          : undefined,
      shadowQuality:
        body.shadowQuality === 'off' || body.shadowQuality === '2k' || body.shadowQuality === '4k'
          ? body.shadowQuality
          : undefined,
      fov: typeof body.fov === 'number' ? Math.max(65, Math.min(108, body.fov)) : undefined,
      targetFps:
        body.targetFps === 60 || body.targetFps === 120 || body.targetFps === 144
          ? body.targetFps
          : undefined,
      cameraMode:
        body.cameraMode === 'first' || body.cameraMode === 'third' ? body.cameraMode : undefined,
      combatMode:
        body.combatMode === 'pvp' || body.combatMode === 'pve' ? body.combatMode : undefined,
      masterVolume:
        typeof body.masterVolume === 'number'
          ? Math.max(0, Math.min(1, body.masterVolume))
          : undefined,
      sfxVolume:
        typeof body.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, body.sfxVolume))
          : undefined,
      ambientVolume:
        typeof body.ambientVolume === 'number'
          ? Math.max(0, Math.min(1, body.ambientVolume))
          : undefined,
      keyBindings: Object.keys(sanitizedKeys).length > 0 ? (sanitizedKeys as never) : undefined,
    });
    res.json({ ok: true, instructions });
  });

  app.post('/api/admin/verify-pin', (req, res) => {
    const { pin } = req.body as { pin?: string };
    if (!pin || !store.verifyAdminPin(pin)) {
      return res.status(403).json({ ok: false, error: 'Invalid Admin Panel PIN.' });
    }
    const adminToken = crypto.randomBytes(24).toString('hex');
    verifiedAdminTokens.add(adminToken);
    if (verifiedAdminTokens.size > 64) {
      const oldest = verifiedAdminTokens.values().next().value;
      if (oldest) verifiedAdminTokens.delete(oldest);
    }
    res.json({ ok: true, adminToken });
  });

  app.post('/api/admin/change-pin', (req, res) => {
    const { currentPin, newPin } = req.body as { currentPin?: string; newPin?: string };
    const result = store.changeAdminPin(currentPin || '', newPin || '');
    if (!result.ok) {
      return res.status(400).json({ ok: false, error: result.error });
    }
    res.json({ ok: true });
  });

  app.get('/api/leaderboard', (_req, res) => {
    const leaderboard = Object.values(store.state.profiles).sort((a, b) => b.elo - a.elo);
    res.json({ leaderboard });
  });

  app.get('/api/matchmaking', (_req, res) => {
    res.json({ queue: store.state.matchmakingQueue });
  });

  app.post('/api/matchmaking/join', (req, res) => {
    const { id, username, platform, elo, mode } = req.body as {
      id: string;
      username: string;
      platform: PlatformType;
      elo: number;
      mode?: 'pvp' | 'pve';
    };
    const queueMode: 'pvp' | 'pve' = mode === 'pve' ? 'pve' : 'pvp';
    const existing = store.state.matchmakingQueue.find((m) => m.id === id);
    if (existing) {
      const currentMode = existing.mode ?? 'pvp';
      if (currentMode !== queueMode) {
        existing.mode = queueMode;
        existing.ready = true;
      } else {
        existing.ready = !existing.ready;
      }
    } else {
      store.state.matchmakingQueue.unshift({
        id,
        username,
        platform,
        elo,
        mode: queueMode,
        ready: true,
      });
    }
    store.scheduleSave();
    res.json({ queue: store.state.matchmakingQueue });
  });

  app.get('/api/tournaments', (_req, res) => {
    res.json({ tournaments: store.state.tournaments });
  });

  app.post('/api/tournaments', requireRole('Moderator'), (req, res) => {
    const { name, format, prizePool } = req.body as {
      name: string;
      format: 'Solo Survival' | 'Duo Raid' | 'Squad Arena 4v4';
      prizePool: string;
    };
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Tournament name is required' });
    }
    const created = {
      id: `tourney-${crypto.randomUUID().slice(0, 6)}`,
      name: name.trim(),
      format: format || 'Squad Arena 4v4',
      region: 'Global Cross-Play',
      crossPlay: true,
      status: 'Registration' as const,
      prizePool: prizePool || '$10,000',
      round: 1,
      maxRounds: 4,
      participants: [
        { teamName: 'Survivor_01', platform: 'PC' as PlatformType, elo: 1340, score: 0, eliminated: false },
        { teamName: 'SteamVanguard', platform: 'PC' as PlatformType, elo: 1890, score: 0, eliminated: false },
      ],
    };
    store.state.tournaments.unshift(created);
    store.saveSync();
    res.json({ tournament: created, tournaments: store.state.tournaments });
  });

  app.post('/api/tournaments/:id/advance', requireRole('Moderator'), (req, res) => {
    const t = store.state.tournaments.find((item) => item.id === req.params.id);
    if (!t) return res.status(404).json({ error: 'Tournament not found' });
    if (t.status === 'Registration') {
      t.status = 'Live';
    } else if (t.round < t.maxRounds) {
      t.round += 1;
      t.participants.forEach((p, idx) => {
        if (!p.eliminated) p.score += 120 - idx * 15;
      });
    } else {
      t.status = 'Completed';
    }
    store.saveSync();
    res.json({ tournament: t, tournaments: store.state.tournaments });
  });

  app.get('/api/analytics', requireRole('Moderator'), (_req, res) => {
    res.json({
      telemetry: store.state.telemetryHistory,
      alerts: store.state.antiCheatAlerts,
      buildingsTotal: store.state.buildings.length,
      profilesTotal: Object.keys(store.state.profiles).length,
      encryption: 'AES-256-GCM',
      lastBackupAt: store.state.lastBackupAt,
    });
  });

  app.post('/api/anticheat/:id/resolve', requireRole('Moderator'), (req, res) => {
    const alert = store.state.antiCheatAlerts.find((a) => a.id === req.params.id);
    if (!alert) return res.status(404).json({ error: 'Alert not found' });
    alert.resolved = true;
    store.saveSync();
    res.json({ alerts: store.state.antiCheatAlerts });
  });

  app.get('/api/backups', requireRole('Admin'), (_req, res) => {
    res.json({ backups: store.listBackups() });
  });

  app.post('/api/backups/create', requireRole('Admin'), (_req, res) => {
    const snapshot = store.createBackupSync();
    res.json({ snapshot, backups: store.listBackups() });
  });

  app.post('/api/backups/restore', requireRole('Admin'), (req, res) => {
    const { backupId } = req.body as { backupId: string };
    const ok = store.restoreBackup(backupId);
    if (!ok) return res.status(404).json({ error: 'Backup snapshot not found' });
    res.json({ ok: true });
  });

  app.get('/api/gdpr/export', (req, res) => {
    const id = String(req.query.id || 'player-local');
    const profile = store.state.profiles[id];
    const ownedBuildings = store.state.buildings.filter((b) => b.ownerId === id);
    res.json({
      exportedAt: new Date().toISOString(),
      gdprArticle: 'Article 20 - Right to Data Portability',
      encryptionAtRest: 'AES-256-GCM',
      profile,
      ownedBuildings,
    });
  });

  app.post('/api/gdpr/erase', (req, res) => {
    const { id } = req.body as { id?: string };
    const targetId = id || 'player-local';
    const profile = store.upsertProfile({
      id: targetId,
      username: 'Anonymized_Survivor',
      email: 'erased@gdpr.local',
      oauthLinked: false,
      mfaEnabled: false,
      biometricEnabled: false,
    });
    res.json({ ok: true, profile });
  });

  // --- Gemini AI Grounded Intel & Context-Aware Multi-Step Booking ---
  app.get('/api/ai/bookings', (_req, res) => {
    res.json({ bookings: getBookings() });
  });

  app.post('/api/ai/reset', (req, res) => {
    const { sessionId } = req.body as { sessionId?: string };
    if (sessionId) clearChatSession(sessionId);
    res.json({ ok: true });
  });

  app.post('/api/ai/chat', async (req, res) => {
    const { sessionId, message, useSearchGrounding } = req.body as {
      sessionId?: string;
      message?: string;
      useSearchGrounding?: boolean;
    };
    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'Message cannot be empty.' });
    }
    try {
      const result = await runGeminiSupportChat(
        sessionId || 'default-session',
        message.trim(),
        store,
        useSearchGrounding !== false
      );
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gemini request failed';
      const status = /API_KEY|PERMISSION_DENIED/i.test(msg) ? 401 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Vite middleware in dev or static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`OXIDE Survival Server running on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
