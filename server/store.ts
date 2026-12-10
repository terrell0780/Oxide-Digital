import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  BUILDING_TIER_HP,
  calculateEloDelta,
  getRankTier,
  groundHeightAt,
} from '../src/game/rules';
import type {
  AntiCheatAlert,
  BackupSnapshot,
  BuildingPiece,
  MatchmakingPlayer,
  PlatformType,
  ServerShard,
  TelemetryPoint,
  Tournament,
  UserProfile,
  UserRole,
  CustomInstructionsConfig,
} from '../src/game/types';
import {
  DEFAULT_CUSTOM_INSTRUCTIONS,
  DEFAULT_KEY_BINDINGS,
} from '../src/game/customInstructions';

export interface PersistedDatabase {
  servers: ServerShard[];
  buildings: BuildingPiece[];
  profiles: Record<string, UserProfile>;
  tournaments: Tournament[];
  antiCheatAlerts: AntiCheatAlert[];
  matchmakingQueue: MatchmakingPlayer[];
  telemetryHistory: TelemetryPoint[];
  lastBackupAt: string;
  customInstructions?: CustomInstructionsConfig;
  adminPin?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DB_FILE = path.join(DATA_DIR, 'oxide_world.enc.json');
const KEY_FILE = path.join(DATA_DIR, '.encryption.key');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function getMasterKey(): Buffer {
  ensureDirs();
  const envKey = process.env.OXIDE_ENCRYPTION_KEY;
  if (envKey && envKey.length >= 32) {
    return crypto.createHash('sha256').update(envKey).digest();
  }
  if (fs.existsSync(KEY_FILE)) {
    return Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex');
  }
  const generated = crypto.randomBytes(32);
  fs.writeFileSync(KEY_FILE, generated.toString('hex'), { mode: 0o600 });
  return generated;
}

function encryptPayload(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    alg: 'aes-256-gcm',
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    data: encrypted.toString('hex'),
  });
}

function decryptPayload(raw: string): string {
  const parsed = JSON.parse(raw) as { alg: string; iv: string; tag: string; data: string };
  const key = getMasterKey();
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(parsed.iv, 'hex')
  );
  decipher.setAuthTag(Buffer.from(parsed.tag, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function createSeedDatabase(): PersistedDatabase {
  const now = new Date().toISOString();
  const bx = 12;
  const bz = -12;
  const by = groundHeightAt(bx, bz);

  const seedBuildings: BuildingPiece[] = [
    {
      id: 'seed-fnd-1',
      serverId: 'na-west-1',
      ownerId: 'system-architect',
      ownerName: 'Outpost Alpha',
      type: 'foundation',
      tier: 'stone',
      x: bx,
      y: by + 0.35,
      z: bz,
      rotationY: 0,
      hp: BUILDING_TIER_HP.stone,
      maxHp: BUILDING_TIER_HP.stone,
      createdAt: Date.now() - 3600_000,
    },
    {
      id: 'seed-wall-1',
      serverId: 'na-west-1',
      ownerId: 'system-architect',
      ownerName: 'Outpost Alpha',
      type: 'wall',
      tier: 'wood',
      x: bx - 1.5,
      y: by + 0.55,
      z: bz,
      rotationY: Math.PI / 2,
      hp: BUILDING_TIER_HP.wood,
      maxHp: BUILDING_TIER_HP.wood,
      createdAt: Date.now() - 3500_000,
    },
    {
      id: 'seed-door-1',
      serverId: 'na-west-1',
      ownerId: 'system-architect',
      ownerName: 'Outpost Alpha',
      type: 'doorway',
      tier: 'wood',
      x: bx,
      y: by + 0.55,
      z: bz + 1.5,
      rotationY: 0,
      hp: BUILDING_TIER_HP.wood,
      maxHp: BUILDING_TIER_HP.wood,
      createdAt: Date.now() - 3400_000,
    },
    {
      id: 'seed-tc-1',
      serverId: 'na-west-1',
      ownerId: 'system-architect',
      ownerName: 'Outpost Alpha',
      type: 'tool_cupboard',
      tier: 'wood',
      x: bx + 0.5,
      y: by + 0.55,
      z: bz - 0.5,
      rotationY: 0,
      hp: 150,
      maxHp: 150,
      createdAt: Date.now() - 3300_000,
    },
  ];

  const seedProfiles: Record<string, UserProfile> = {
    'player-local': {
      id: 'player-local',
      username: 'Survivor_01',
      email: 'survivor01@oxide.gg',
      platform: 'PC',
      role: 'Admin',
      elo: 1340,
      rankTier: getRankTier(1340),
      kills: 14,
      deaths: 4,
      resourcesGathered: 1240,
      structuresBuilt: 18,
      oauthLinked: true,
      mfaEnabled: true,
      biometricEnabled: false,
      gdprConsentAt: now,
      lastSyncedAt: now,
    },
    'pro-kael': {
      id: 'pro-kael',
      username: 'KaelVanguard',
      email: 'kael@oxide.gg',
      platform: 'PC',
      role: 'Survivor',
      elo: 2145,
      rankTier: getRankTier(2145),
      kills: 89,
      deaths: 19,
      resourcesGathered: 14200,
      structuresBuilt: 164,
      oauthLinked: true,
      mfaEnabled: true,
      biometricEnabled: true,
      gdprConsentAt: now,
      lastSyncedAt: now,
    },
    'pro-mira': {
      id: 'pro-mira',
      username: 'SteamMira',
      email: 'mira@oxide.gg',
      platform: 'PC',
      role: 'Moderator',
      elo: 1890,
      rankTier: getRankTier(1890),
      kills: 64,
      deaths: 22,
      resourcesGathered: 9850,
      structuresBuilt: 112,
      oauthLinked: true,
      mfaEnabled: true,
      biometricEnabled: true,
      gdprConsentAt: now,
      lastSyncedAt: now,
    },
    'pro-jax': {
      id: 'pro-jax',
      username: 'SteamJax',
      email: 'jax@oxide.gg',
      platform: 'PC',
      role: 'Survivor',
      elo: 1675,
      rankTier: getRankTier(1675),
      kills: 41,
      deaths: 18,
      resourcesGathered: 7600,
      structuresBuilt: 95,
      oauthLinked: true,
      mfaEnabled: false,
      biometricEnabled: false,
      gdprConsentAt: now,
      lastSyncedAt: now,
    },
  };

  const telemetryHistory: TelemetryPoint[] = [];
  for (let i = 14; i >= 0; i--) {
    const t = new Date(Date.now() - i * 5000).toISOString();
    telemetryHistory.push({
      ts: t,
      ccu: 312 + ((i * 7) % 19),
      tickRateHz: 60,
      latencyP95Ms: 24 + (i % 6),
      cpuPct: 34 + (i % 9),
      memMb: 482 + (i % 14),
      antiCheatFlags: i % 5 === 0 ? 1 : 0,
    });
  }

  return {
    servers: [
      {
        id: 'na-west-1',
        name: 'OXIDE Official | NA-West Rustopia 2x',
        region: 'NA-West',
        mode: 'Modded 2x',
        ruleset: 'PvP',
        mapName: 'Procedural Cobalt Island 4K',
        maxPlayers: 150,
        activePlayers: 118,
        pingMs: 22,
        wipeCycle: 'Weekly · Thu 14:00 PST',
        crossPlay: ['PC'],
        antiCheatEnabled: true,
        tickRateHz: 60,
      },
      {
        id: 'na-pve-1',
        name: 'OXIDE Sanctuary | NA-West PvE Base Builder',
        region: 'NA-West',
        mode: 'Official 1x',
        ruleset: 'PvE',
        mapName: 'Procedural Cobalt Island 4K',
        maxPlayers: 120,
        activePlayers: 84,
        pingMs: 24,
        wipeCycle: 'Monthly · No Raid',
        crossPlay: ['PC'],
        antiCheatEnabled: true,
        tickRateHz: 60,
      },
      {
        id: 'eu-central-1',
        name: 'Facepunch Heritage | EU-Central 1x',
        region: 'EU-Central',
        mode: 'Official 1x',
        ruleset: 'PvP',
        mapName: 'Hapis Ridge Remastered',
        maxPlayers: 200,
        activePlayers: 164,
        pingMs: 48,
        wipeCycle: 'Bi-Weekly · Force Wipe',
        crossPlay: ['PC'],
        antiCheatEnabled: true,
        tickRateHz: 60,
      },
      {
        id: 'apac-tokyo-1',
        name: 'APAC Tokyo | Hardcore Primitive',
        region: 'APAC-Tokyo',
        mode: 'Hardcore',
        ruleset: 'PvP',
        mapName: 'Savas Atoll Sector',
        maxPlayers: 100,
        activePlayers: 72,
        pingMs: 64,
        wipeCycle: 'Monthly · 1st Thu',
        crossPlay: ['PC'],
        antiCheatEnabled: true,
        tickRateHz: 60,
      },
      {
        id: 'tourney-arena-1',
        name: 'OXIDE Championship | Ranked Arena #1',
        region: 'NA-East',
        mode: 'Tournament Arena',
        ruleset: 'PvP',
        mapName: 'Monument Dome Alpha',
        maxPlayers: 64,
        activePlayers: 32,
        pingMs: 19,
        wipeCycle: 'Match-Scoped',
        crossPlay: ['PC'],
        antiCheatEnabled: true,
        tickRateHz: 120,
      },
    ],
    buildings: seedBuildings,
    profiles: seedProfiles,
    tournaments: [
      {
        id: 'tourney-cobalt-cup',
        name: 'Cobalt Island Autumn Major',
        format: 'Squad Arena 4v4',
        region: 'Global Steam PC',
        crossPlay: true,
        status: 'Live',
        prizePool: '$25,000',
        round: 2,
        maxRounds: 4,
        participants: [
          { teamName: 'RustVanguard', platform: 'PC', elo: 2145, score: 420, eliminated: false },
          { teamName: 'CobaltRaiders', platform: 'PC', elo: 1980, score: 385, eliminated: false },
          { teamName: 'IronForge', platform: 'PC', elo: 1840, score: 310, eliminated: false },
          { teamName: 'ScrapSyndicate', platform: 'PC', elo: 1790, score: 240, eliminated: true },
        ],
      },
      {
        id: 'tourney-solo-wipe',
        name: 'Fresh Wipe Solo Qualifier',
        format: 'Solo Survival',
        region: 'NA-West',
        crossPlay: true,
        status: 'Registration',
        prizePool: '$5,000',
        round: 1,
        maxRounds: 3,
        participants: [
          { teamName: 'KaelVanguard', platform: 'PC', elo: 2145, score: 0, eliminated: false },
          { teamName: 'SteamMira', platform: 'PC', elo: 1890, score: 0, eliminated: false },
        ],
      },
    ],
    antiCheatAlerts: [
      {
        id: 'ac-seed-1',
        playerId: 'ext-8812',
        playerName: 'RoguePacket99',
        serverId: 'eu-central-1',
        type: 'SPEED_HACK',
        severity: 'CRITICAL',
        detail: 'Velocity 34.2 m/s exceeded 18.1 m/s authoritative threshold; position rolled back.',
        timestamp: new Date(Date.now() - 180_000).toISOString(),
        resolved: false,
      },
      {
        id: 'ac-seed-2',
        playerId: 'ext-4401',
        playerName: 'SkyWalker_X',
        serverId: 'na-west-1',
        type: 'FLY_HACK',
        severity: 'MEDIUM',
        detail: 'Altitude +19.4m above terrain without building support.',
        timestamp: new Date(Date.now() - 420_000).toISOString(),
        resolved: true,
      },
    ],
    matchmakingQueue: [
      { id: 'mm-1', username: 'KaelVanguard', platform: 'PC', elo: 2145, mode: 'pvp', ready: true },
      { id: 'mm-2', username: 'SteamMira', platform: 'PC', elo: 1890, mode: 'pvp', ready: true },
      { id: 'mm-3', username: 'SteamJax', platform: 'PC', elo: 1675, mode: 'pve', ready: true },
      { id: 'mm-4', username: 'NovaArchitect', platform: 'PC', elo: 1580, mode: 'pve', ready: true },
    ],
    telemetryHistory,
    lastBackupAt: now,
  };
}

export class EncryptedStore {
  private db: PersistedDatabase;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    ensureDirs();
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const decrypted = decryptPayload(raw);
        this.db = JSON.parse(decrypted) as PersistedDatabase;
        if (!this.db.customInstructions) {
          this.db.customInstructions = { ...DEFAULT_CUSTOM_INSTRUCTIONS };
        }
        if (!this.db.adminPin) {
          this.db.adminPin = '195151';
        }
        this.db.servers = (this.db.servers || []).map((srv) => ({
          ...srv,
          ruleset: srv.ruleset ?? 'PvP',
        }));
        if (!this.db.servers.some((s) => s.id === 'na-pve-1')) {
          this.db.servers.splice(1, 0, {
            id: 'na-pve-1',
            name: 'OXIDE Sanctuary | NA-West PvE Base Builder',
            region: 'NA-West',
            mode: 'Official 1x',
            ruleset: 'PvE',
            mapName: 'Procedural Cobalt Island 4K',
            maxPlayers: 120,
            activePlayers: 84,
            pingMs: 24,
            wipeCycle: 'Monthly · No Raid',
            crossPlay: ['PC'],
            antiCheatEnabled: true,
            tickRateHz: 60,
          });
        }
        this.db.matchmakingQueue = (this.db.matchmakingQueue || []).map((m) => ({
          ...m,
          mode: m.mode ?? (m.id === 'mm-3' ? 'pve' : 'pvp'),
        }));
        if (!this.db.matchmakingQueue.some((m) => m.id === 'mm-4')) {
          this.db.matchmakingQueue.push({
            id: 'mm-4',
            username: 'NovaArchitect',
            platform: 'PC',
            elo: 1580,
            mode: 'pve',
            ready: true,
          });
        }
      } catch {
        this.db = createSeedDatabase();
        this.db.customInstructions = { ...DEFAULT_CUSTOM_INSTRUCTIONS };
        this.db.adminPin = '195151';
        this.saveSync();
      }
    } else {
      this.db = createSeedDatabase();
      this.db.customInstructions = { ...DEFAULT_CUSTOM_INSTRUCTIONS };
      this.db.adminPin = '195151';
      this.saveSync();
      this.createBackupSync();
    }
  }

  get state(): PersistedDatabase {
    return this.db;
  }

  saveSync() {
    ensureDirs();
    const encrypted = encryptPayload(JSON.stringify(this.db));
    fs.writeFileSync(DB_FILE, encrypted, 'utf8');
  }

  scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveSync();
    }, 250);
  }

  createBackupSync(): BackupSnapshot {
    ensureDirs();
    const id = `backup-${Date.now()}`;
    const filename = path.join(BACKUP_DIR, `${id}.enc.json`);
    const encrypted = encryptPayload(JSON.stringify(this.db));
    fs.writeFileSync(filename, encrypted, 'utf8');
    this.db.lastBackupAt = new Date().toISOString();
    this.saveSync();
    return {
      id,
      createdAt: this.db.lastBackupAt,
      sizeBytes: Buffer.byteLength(encrypted, 'utf8'),
      encrypted: true,
      algorithm: 'AES-256-GCM',
      buildingsCount: this.db.buildings.length,
      profilesCount: Object.keys(this.db.profiles).length,
    };
  }

  listBackups(): BackupSnapshot[] {
    ensureDirs();
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith('.enc.json'))
      .sort()
      .reverse()
      .slice(0, 12);

    return files.map((file) => {
      const fullPath = path.join(BACKUP_DIR, file);
      const stat = fs.statSync(fullPath);
      return {
        id: file.replace('.enc.json', ''),
        createdAt: stat.mtime.toISOString(),
        sizeBytes: stat.size,
        encrypted: true,
        algorithm: 'AES-256-GCM',
        buildingsCount: this.db.buildings.length,
        profilesCount: Object.keys(this.db.profiles).length,
      };
    });
  }

  restoreBackup(backupId: string): boolean {
    const safeId = backupId.replace(/[^a-zA-Z0-9_-]/g, '');
    const filePath = path.join(BACKUP_DIR, `${safeId}.enc.json`);
    if (!fs.existsSync(filePath)) return false;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(decryptPayload(raw)) as PersistedDatabase;
    this.db = parsed;
    this.saveSync();
    return true;
  }

  upsertProfile(partial: Partial<UserProfile> & { id: string }): UserProfile {
    const now = new Date().toISOString();
    const existing = this.db.profiles[partial.id];
    const nextElo = partial.elo ?? existing?.elo ?? 1200;
    const profile: UserProfile = {
      id: partial.id,
      username: partial.username ?? existing?.username ?? 'Survivor',
      email: partial.email ?? existing?.email ?? 'survivor@oxide.gg',
      platform: (partial.platform as PlatformType) ?? existing?.platform ?? 'PC',
      role: (partial.role as UserRole) ?? existing?.role ?? 'Survivor',
      elo: nextElo,
      rankTier: getRankTier(nextElo),
      kills: partial.kills ?? existing?.kills ?? 0,
      deaths: partial.deaths ?? existing?.deaths ?? 0,
      resourcesGathered: partial.resourcesGathered ?? existing?.resourcesGathered ?? 0,
      structuresBuilt: partial.structuresBuilt ?? existing?.structuresBuilt ?? 0,
      oauthLinked: partial.oauthLinked ?? existing?.oauthLinked ?? true,
      mfaEnabled: partial.mfaEnabled ?? existing?.mfaEnabled ?? false,
      biometricEnabled: partial.biometricEnabled ?? existing?.biometricEnabled ?? false,
      gdprConsentAt: existing?.gdprConsentAt ?? now,
      lastSyncedAt: now,
      arcadeHighScore: partial.arcadeHighScore ?? existing?.arcadeHighScore ?? 0,
      casinoScrapNet: partial.casinoScrapNet ?? existing?.casinoScrapNet ?? 0,
    };
    this.db.profiles[profile.id] = profile;
    this.scheduleSave();
    return profile;
  }

  getCustomInstructions(): CustomInstructionsConfig {
    if (!this.db.customInstructions) {
      this.db.customInstructions = { ...DEFAULT_CUSTOM_INSTRUCTIONS };
    }
    return {
      ...DEFAULT_CUSTOM_INSTRUCTIONS,
      ...this.db.customInstructions,
      keyBindings: {
        ...DEFAULT_KEY_BINDINGS,
        ...(this.db.customInstructions.keyBindings || {}),
      },
    };
  }

  saveCustomInstructions(next: Partial<CustomInstructionsConfig>): CustomInstructionsConfig {
    const current = this.getCustomInstructions();
    const updated: CustomInstructionsConfig = {
      ...current,
      ...next,
      keyBindings: {
        ...current.keyBindings,
        ...(next.keyBindings || {}),
      },
      updatedAt: new Date().toISOString(),
    };
    this.db.customInstructions = updated;
    this.saveSync();
    return updated;
  }

  verifyAdminPin(pin: string): boolean {
    const activePin = this.db.adminPin || '195151';
    return String(pin).trim() === activePin;
  }

  changeAdminPin(currentPin: string, newPin: string): { ok: boolean; error?: string } {
    if (!this.verifyAdminPin(currentPin)) {
      return { ok: false, error: 'Current Admin PIN is incorrect.' };
    }
    const cleanNew = String(newPin || '').trim();
    if (!/^[A-Za-z0-9]{4,12}$/.test(cleanNew)) {
      return { ok: false, error: 'New PIN must be 4–12 alphanumeric characters.' };
    }
    this.db.adminPin = cleanNew;
    this.saveSync();
    return { ok: true };
  }

  recordKillElo(winnerId: string, loserElo = 1250): UserProfile | null {
    const profile = this.db.profiles[winnerId];
    if (!profile) return null;
    const delta = calculateEloDelta(profile.elo, loserElo);
    profile.elo += delta;
    profile.kills += 1;
    profile.rankTier = getRankTier(profile.elo);
    profile.lastSyncedAt = new Date().toISOString();
    this.scheduleSave();
    return profile;
  }
}
