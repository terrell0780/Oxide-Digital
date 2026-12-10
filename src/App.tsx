import { useCallback, useEffect, useRef, useState } from 'react';
import { AiSupportModal } from './components/AiSupportModal';
import { CasinoStoreModal } from './components/CasinoStoreModal';
import { CraftingModal } from './components/CraftingModal';
import { CustomInstructionsModal } from './components/CustomInstructionsModal';
import { EmoteRadialWheel } from './components/EmoteRadialWheel';
import { HudOverlay } from './components/HudOverlay';
import { MapOverlay } from './components/MapOverlay';
import { OpsDashboardModal } from './components/OpsDashboardModal';
import { GameOverModal, PauseModal } from './components/PauseModal';
import { ServerLobbyModal } from './components/ServerLobbyModal';
import { TitleScreen } from './components/TitleScreen';
import { SurvivalWorld, type HudSnapshot } from './engine/SurvivalWorld';
import type { StoreItem } from './game/casinoStore';
import { DEFAULT_CUSTOM_INSTRUCTIONS } from './game/customInstructions';
import { calculateDayNightState } from './game/rules';
import type {
  AntiCheatAlert,
  BuildingPiece,
  ChatMessage,
  CombatRuleset,
  CraftingRecipe,
  EmoteId,
  GamePhase,
  HotbarSlot,
  KillFeedEntry,
  RemotePlayer,
  ResourceBag,
  RunSummary,
  ServerShard,
  TelemetryPoint,
  UserProfile,
  CustomInstructionsConfig,
} from './game/types';

const INITIAL_PROFILE: UserProfile = {
  id: 'player-local',
  username: 'Survivor_01',
  email: 'survivor01@oxide.gg',
  platform: 'PC',
  role: 'Admin',
  elo: 1340,
  rankTier: 'Sheet Metal',
  kills: 14,
  deaths: 4,
  resourcesGathered: 1240,
  structuresBuilt: 18,
  oauthLinked: true,
  mfaEnabled: true,
  biometricEnabled: false,
  gdprConsentAt: new Date().toISOString(),
  lastSyncedAt: new Date().toISOString(),
};

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  hunger: 92,
  thirst: 88,
  rads: 0,
  hasSleepingBag: false,
  furnaceCount: 0,
  compassDeg: 0,
  dayNight: calculateDayNightState(85, 240),
  promptText: '',
  hitmarkerActive: false,
  hurtFlash: 0,
  gamepadConnected: false,
  buildPieceType: 'foundation',
  nearbyPlayers: 1,
  timeSurvivedSec: 0,
  resourcesGathered: 0,
  structuresBuilt: 0,
  hostilesEliminated: 0,
  cameraMode: 'third',
  actionKeyLabel: 'E',
  cameraKeyLabel: 'F',
  emoteKeyLabel: 'X',
  mapKeyLabel: 'M',
  activeEmote: null,
  biome: 'city',
  biomeLabel: 'METRO CITY',
  playerX: 0,
  playerY: 1.3,
  playerZ: 8,
  gridCoord: 'E5',
  discoveredMonuments: ['metro-boulevard'],
  combatMode: 'pvp',
  respawnX: null,
  respawnZ: null,
  godMode: false,
  flyMode: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<SurvivalWorld | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  const [activeModal, setActiveModal] = useState<
    'none' | 'craft' | 'lobby' | 'ops' | 'ai' | 'casino' | 'instructions'
  >('none');
  const activeModalRef = useRef(activeModal);
  activeModalRef.current = activeModal;

  const [customInstructions, setCustomInstructions] = useState<CustomInstructionsConfig>(
    DEFAULT_CUSTOM_INSTRUCTIONS
  );
  const customInstructionsRef = useRef<CustomInstructionsConfig>(customInstructions);
  customInstructionsRef.current = customInstructions;
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const adminUnlockedRef = useRef(adminUnlocked);
  adminUnlockedRef.current = adminUnlocked;
  const [adminToken, setAdminToken] = useState('');
  const adminTokenRef = useRef(adminToken);
  adminTokenRef.current = adminToken;
  const [adminGodMode, setAdminGodMode] = useState(false);
  const adminGodModeRef = useRef(adminGodMode);
  adminGodModeRef.current = adminGodMode;
  const [adminFlyMode, setAdminFlyMode] = useState(false);
  const adminFlyModeRef = useRef(adminFlyMode);
  adminFlyModeRef.current = adminFlyMode;

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [resources, setResources] = useState<ResourceBag>({
    wood: 120,
    stone: 80,
    metal: 20,
    scrap: 15,
    cloth: 20,
  });
  const [hotbar, setHotbar] = useState<HotbarSlot[]>([]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [muted, setMuted] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const [profile, setProfile] = useState<UserProfile>(INITIAL_PROFILE);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const [activeServer, setActiveServer] = useState<{ id: string; name: string }>({
    id: 'na-west-1',
    name: 'OXIDE Official | NA-West Rustopia 2x',
  });
  const activeServerRef = useRef(activeServer);
  activeServerRef.current = activeServer;

  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [liveAlerts, setLiveAlerts] = useState<AntiCheatAlert[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;
  const [mapOpen, setMapOpen] = useState(false);
  const mapOpenRef = useRef(mapOpen);
  mapOpenRef.current = mapOpen;
  const [emoteWheelOpen, setEmoteWheelOpen] = useState(false);
  const emoteWheelOpenRef = useRef(emoteWheelOpen);
  emoteWheelOpenRef.current = emoteWheelOpen;
  const [hoveredEmote, setHoveredEmote] = useState<EmoteId | null>(null);
  const hoveredEmoteRef = useRef<EmoteId | null>(hoveredEmote);
  hoveredEmoteRef.current = hoveredEmote;
  const [toastAlert, setToastAlert] = useState<string>('');
  const micStreamRef = useRef<MediaStream | null>(null);

  // Sync body dataset.state for game shell & verification
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Load initial profile + telemetry from backend
  useEffect(() => {
    fetch('/api/profile?id=player-local')
      .then((r) => r.json())
      .then((d) => {
        if (d.profile) setProfile(d.profile);
      })
      .catch(() => {});

    fetch('/api/analytics', { headers: { 'x-oxide-role': 'Admin' } })
      .then((r) => r.json())
      .then((d) => {
        if (d.telemetry) setTelemetry(d.telemetry);
        if (d.alerts) setLiveAlerts(d.alerts);
      })
      .catch(() => {});

    fetch('/api/instructions')
      .then((r) => r.json())
      .then((d) => {
        if (d.instructions) {
          setCustomInstructions(d.instructions);
          worldRef.current?.applyGraphicsConfig(d.instructions);
        }
      })
      .catch(() => {});
  }, []);

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  // Mount Three.js SurvivalWorld once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const world = new SurvivalWorld(el, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onResourcesChange: (nextBag) => setResources(nextBag),
      onHotbarChange: (slots, idx) => {
        setHotbar(slots);
        setActiveSlot(idx);
      },
      onGameOver: (summary) => {
        setRunSummary(summary);
        setPhase('gameover');
        setActiveModal('none');
      },
      onSendMove: (x, y, z, yaw, activeTool, hp) => {
        sendWs({ type: 'player:move', x, y, z, yaw, activeTool, hp });
      },
      onPlaceBuilding: (piece) => {
        sendWs({ type: 'building:place', piece });
      },
      onUpgradeBuilding: (buildingId) => {
        sendWs({ type: 'building:upgrade', buildingId });
      },
      onKillEnemyElo: (enemyElo) => {
        fetch('/api/profile/kill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileId: 'player-local', enemyElo }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.profile) setProfile(d.profile);
          })
          .catch(() => {});
      },
      onCameraModeChange: (mode) => {
        setCustomInstructions((prev) => ({ ...prev, cameraMode: mode }));
      },
      onEmoteTriggered: (emote) => {
        sendWs({ type: 'player:emote', emote });
      },
      onPlayerDeathTelemetry: (killer, victim, weapon, victimIsPlayer) => {
        const localName = profileRef.current.username;
        sendWs({
          type: 'telemetry:kill',
          killer: killer === 'You' ? localName : killer,
          victim: victim === 'You' ? localName : victim,
          weapon,
          victimIsPlayer,
        });
      },
    });

    worldRef.current = world;
    world.applyGraphicsConfig(customInstructionsRef.current);
    world.setPhase(phaseRef.current);

    return () => {
      world.dispose();
      worldRef.current = null;
    };
  }, [sendWs]);

  // Keep world phase synced when React phase or modal opens
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    const effectivePhase: GamePhase =
      phase === 'playing' && activeModal !== 'none' ? 'paused' : phase;
    world.setPhase(effectivePhase);
    if (phase !== 'playing' || activeModal !== 'none') {
      setChatOpen(false);
      setMapOpen(false);
      setEmoteWheelOpen(false);
      setHoveredEmote(null);
      world.setEmoteWheelOpen(false);
    }
  }, [phase, activeModal]);

  // WebSocket Multiplayer & Real-Time Ops Connection
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'join',
            serverId: activeServerRef.current.id,
            playerId: profile.id,
            username: profile.username,
            platform: profile.platform,
            elo: profile.elo,
          })
        );
        if (adminTokenRef.current) {
          ws.send(
            JSON.stringify({
              type: 'admin:privileges',
              adminToken: adminTokenRef.current,
              flyMode: adminFlyModeRef.current,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data));
        } catch {
          return;
        }
        const world = worldRef.current;

        if (msg.type === 'init') {
          if (typeof msg.worldTimeSec === 'number') {
            world?.syncWorldTime(msg.worldTimeSec);
          }
          if (Array.isArray(msg.buildings)) {
            world?.setBuildingsFromServer(msg.buildings as BuildingPiece[]);
          }
          if (Array.isArray(msg.players)) {
            world?.setRemotePlayers(msg.players as RemotePlayer[]);
          }
          if (Array.isArray(msg.chatMessages)) {
            setChatMessages(msg.chatMessages as ChatMessage[]);
          }
          if (Array.isArray(msg.killFeed)) {
            setKillFeed(msg.killFeed as KillFeedEntry[]);
          }
        } else if (msg.type === 'chat:message') {
          const incoming = msg.message as ChatMessage | undefined;
          if (incoming && incoming.id) {
            setChatMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev.slice(-39), incoming]
            );
          }
        } else if (msg.type === 'telemetry:killfeed') {
          const entry = msg.entry as KillFeedEntry | undefined;
          if (entry && entry.id) {
            setKillFeed((prev) =>
              prev.some((k) => k.id === entry.id) ? prev : [entry, ...prev.slice(0, 19)]
            );
          }
        } else if (msg.type === 'building:created' || msg.type === 'building:updated') {
          if (msg.piece) world?.upsertBuildingPiece(msg.piece as BuildingPiece);
        } else if (msg.type === 'building:deleted') {
          world?.removeBuildingPiece(String(msg.buildingId || ''));
        } else if (msg.type === 'player:joined' || msg.type === 'player:moved') {
          if (msg.player) world?.upsertRemotePlayer(msg.player as RemotePlayer);
        } else if (msg.type === 'player:emote') {
          const emote = msg.emote;
          if (
            msg.playerId &&
            (emote === 'wave' || emote === 'dance' || emote === 'surrender')
          ) {
            world?.setRemoteEmote(String(msg.playerId), emote);
          }
        } else if (msg.type === 'player:left') {
          world?.removeRemotePlayer(String(msg.id || ''));
        } else if (msg.type === 'anticheat:correct') {
          world?.applyAuthoritativeCorrection(
            Number(msg.x ?? 0),
            Number(msg.y ?? 1.5),
            Number(msg.z ?? 8)
          );
          setToastAlert(`Anti-Cheat Correction: ${String(msg.reason || 'Movement Violation')}`);
          window.setTimeout(() => setToastAlert(''), 3500);
        } else if (msg.type === 'telemetry:tick') {
          if (msg.point) {
            setTelemetry((prev) => [...prev.slice(-29), msg.point as TelemetryPoint]);
          }
        } else if (msg.type === 'ops:alert') {
          const alert = msg.alert as AntiCheatAlert;
          if (alert) {
            setLiveAlerts((prev) => [alert, ...prev.slice(0, 49)]);
            setToastAlert(`SECURITY ALERT [${alert.severity}]: ${alert.playerName} — ${alert.type}`);
            window.setTimeout(() => setToastAlert(''), 4500);
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(`OXIDE Anti-Cheat: ${alert.type}`, {
                body: `${alert.playerName} (${alert.serverId}) — ${alert.detail}`,
              });
            }
          }
        }
      };

      ws.onclose = () => {
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connect, 1500);
        }
      };
    };

    connect();
    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [profile.id, profile.username, profile.platform, profile.elo]);

  const handleStartGame = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    worldRef.current?.audio.unlock();
    worldRef.current?.audio.playUiClick();
    setActiveModal('none');
    setRunSummary(null);
    setPhase('playing');
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      worldRef.current?.audio.setMuted(next);
      if (!next) {
        worldRef.current?.audio.unlock();
        worldRef.current?.audio.playUiClick();
      }
      return next;
    });
  }, []);

  const handleToggleVoice = useCallback(async () => {
    worldRef.current?.audio.playVoiceSquelch();
    if (!voiceActive) {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          micStreamRef.current = stream;
        }
      } catch {
        // Headless or mic-denied fallback still enables PTT visual & radio squelch
      }
      setVoiceActive(true);
      sendWs({ type: 'voice:speaking', speaking: true });
    } else {
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      setVoiceActive(false);
      sendWs({ type: 'voice:speaking', speaking: false });
    }
  }, [voiceActive, sendWs]);

  const handleSaveInstructions = useCallback(async (next: CustomInstructionsConfig) => {
    const res = await fetch('/api/instructions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to save instructions');
    const saved = data.instructions || next;
    setCustomInstructions(saved);
    worldRef.current?.applyGraphicsConfig(saved);
  }, []);

  const handleChangeCombatMode = useCallback((mode: CombatRuleset) => {
    const next: CustomInstructionsConfig = {
      ...customInstructionsRef.current,
      combatMode: mode,
      updatedAt: new Date().toISOString(),
    };
    setCustomInstructions(next);
    worldRef.current?.setCombatMode(mode);
    fetch('/api/instructions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ combatMode: mode }),
    }).catch(() => {});
  }, []);

  const handleJoinServer = useCallback(
    (srv: ServerShard) => {
      setActiveServer({ id: srv.id, name: srv.name });
      const shardMode: CombatRuleset = srv.ruleset === 'PvE' ? 'pve' : 'pvp';
      handleChangeCombatMode(shardMode);
      worldRef.current?.spawnRandomly();
      sendWs({
        type: 'join',
        serverId: srv.id,
        playerId: profile.id,
        username: profile.username,
        platform: profile.platform,
        elo: profile.elo,
      });
      setActiveModal('none');
      setPhase('playing');
    },
    [profile.id, profile.username, profile.platform, profile.elo, sendWs, handleChangeCombatMode]
  );

  const handleCraft = useCallback((recipe: CraftingRecipe) => {
    worldRef.current?.craftItem(
      recipe.cost,
      recipe.resultItemId,
      recipe.name,
      recipe.amount,
      recipe.roleHint
    );
  }, []);

  const handleAdjustScrap = useCallback((delta: number) => {
    if (worldRef.current) {
      worldRef.current.adjustResources({ scrap: delta });
    } else {
      setResources((prev) => ({
        ...prev,
        scrap: Math.max(0, Math.round(prev.scrap + delta)),
      }));
    }
  }, []);

  const handleBuyStoreItem = useCallback((item: StoreItem) => {
    if (worldRef.current) {
      return worldRef.current.purchaseStoreItem(
        item.priceScrap,
        item.grantItem,
        item.grantResources,
        item.vitalBoost
      );
    }
    return false;
  }, []);

  const handleRecordCasinoStats = useCallback(
    (arcadeScore: number, scrapNetDelta: number) => {
      fetch('/api/casino/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          arcadeScore,
          scrapNetDelta,
        }),
      })
        .then((r) => r.json())
        .then((d) => {
          if (d.profile) setProfile(d.profile);
        })
        .catch(() => {});
    },
    [profile.id]
  );

  const handleToggleChat = useCallback((forceOpen?: boolean) => {
    setChatOpen((prev) => (typeof forceOpen === 'boolean' ? forceOpen : !prev));
  }, []);

  const handleSendChat = useCallback(
    (text: string) => {
      const clean = text.trim().slice(0, 180);
      if (!clean) return;
      sendWs({ type: 'chat:send', text: clean });
    },
    [sendWs]
  );

  // Global Game Shell Key Bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (phaseRef.current === 'title' && activeModalRef.current === 'none') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartGame();
          return;
        }
      }

      if (phaseRef.current === 'playing' && activeModalRef.current === 'none' && e.code === 'Enter') {
        e.preventDefault();
        setChatOpen((prev) => !prev);
        return;
      }

      if (e.code === 'Escape' && chatOpenRef.current) {
        setChatOpen(false);
        return;
      }

      if (e.code === 'Escape' && mapOpenRef.current && activeModalRef.current === 'none') {
        setMapOpen(false);
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (activeModalRef.current !== 'none') {
          setActiveModal('none');
          return;
        }
        if (phaseRef.current === 'playing') {
          setPhase('paused');
          return;
        }
        if (phaseRef.current === 'paused') {
          setPhase('playing');
          return;
        }
      }

      const kb = customInstructionsRef.current.keyBindings;
      if (e.code === kb.craftingMenu && phaseRef.current === 'playing') {
        e.preventDefault();
        setActiveModal((m) => (m === 'craft' ? 'none' : 'craft'));
      }
      if (e.code === 'KeyL') {
        setActiveModal((m) => (m === 'lobby' ? 'none' : 'lobby'));
      }
      if (e.code === 'KeyO') {
        setActiveModal((m) => (m === 'ops' ? 'none' : 'ops'));
      }
      if (
        e.code === 'KeyC' &&
        !(adminFlyModeRef.current && phaseRef.current === 'playing' && activeModalRef.current === 'none')
      ) {
        setActiveModal((m) => (m === 'ai' ? 'none' : 'ai'));
      }
      if (e.code === 'KeyG') {
        setActiveModal((m) => (m === 'casino' ? 'none' : 'casino'));
      }
      if (e.code === 'KeyI') {
        setActiveModal((m) => (m === 'instructions' ? 'none' : 'instructions'));
      }
      if (e.code === 'KeyU') {
        handleToggleMute();
      }
      if (
        e.code === (kb.mapOverlay || 'KeyM') &&
        phaseRef.current === 'playing' &&
        activeModalRef.current === 'none' &&
        !chatOpenRef.current &&
        !e.repeat
      ) {
        e.preventDefault();
        setMapOpen((prev) => !prev);
      }
      if (e.code === kb.voiceChat && phaseRef.current === 'playing') {
        handleToggleVoice();
      }
      if (
        e.code === 'F6' &&
        adminUnlockedRef.current &&
        phaseRef.current === 'playing' &&
        activeModalRef.current === 'none'
      ) {
        e.preventDefault();
        const nextGod = !adminGodModeRef.current;
        setAdminGodMode(nextGod);
        worldRef.current?.setAdminGodMode(nextGod);
      }
      if (
        e.code === 'F7' &&
        adminUnlockedRef.current &&
        phaseRef.current === 'playing' &&
        activeModalRef.current === 'none'
      ) {
        e.preventDefault();
        const nextFly = !adminFlyModeRef.current;
        setAdminFlyMode(nextFly);
        worldRef.current?.setAdminFlyMode(nextFly);
        sendWs({
          type: 'admin:privileges',
          adminToken: adminTokenRef.current,
          flyMode: nextFly,
        });
      }
      if (
        e.code === kb.emoteMenu &&
        phaseRef.current === 'playing' &&
        activeModalRef.current === 'none' &&
        !chatOpenRef.current &&
        !e.repeat
      ) {
        e.preventDefault();
        setHoveredEmote(null);
        setEmoteWheelOpen(true);
        worldRef.current?.setEmoteWheelOpen(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const kb = customInstructionsRef.current.keyBindings;
      if (e.code === kb.emoteMenu && emoteWheelOpenRef.current) {
        e.preventDefault();
        const chosen = hoveredEmoteRef.current;
        setEmoteWheelOpen(false);
        setHoveredEmote(null);
        worldRef.current?.setEmoteWheelOpen(false);
        if (chosen) {
          worldRef.current?.playEmote(chosen);
        }
      }
    };

    const onWindowBlur = () => {
      if (emoteWheelOpenRef.current) {
        setEmoteWheelOpen(false);
        setHoveredEmote(null);
        worldRef.current?.setEmoteWheelOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [handleStartGame, handleToggleMute, handleToggleVoice, sendWs]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#111315]">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={mountRef}
        data-testid="survival-canvas-mount"
        className="fixed inset-0 w-full h-full"
      />

      {/* Push Security Alert Toast */}
      {toastAlert && (
        <div
          role="status"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-[#cd412b] border border-[#ebe6dd]/40 text-xs font-extrabold uppercase tracking-wider text-[#ebe6dd] shadow-xl"
        >
          {toastAlert}
        </div>
      )}

      {/* Title Screen */}
      {phase === 'title' && activeModal === 'none' && (
        <TitleScreen
          serverName={activeServer.name}
          combatMode={customInstructions.combatMode}
          onChangeCombatMode={handleChangeCombatMode}
          onStart={handleStartGame}
          onOpenLobby={() => setActiveModal('lobby')}
          onOpenOps={() => setActiveModal('ops')}
          onOpenCasino={() => setActiveModal('casino')}
          onOpenInstructions={() => setActiveModal('instructions')}
        />
      )}

      {/* Active Gameplay HUD (hidden when full modals are open so mobile never overlaps) */}
      {phase === 'playing' && activeModal === 'none' && (
        <HudOverlay
          hud={hud}
          resources={resources}
          hotbar={hotbar}
          activeSlot={activeSlot}
          serverName={activeServer.name}
          muted={muted}
          voiceActive={voiceActive}
          chatMessages={chatMessages}
          chatOpen={chatOpen}
          mapOpen={mapOpen}
          emoteWheelOpen={emoteWheelOpen}
          killFeed={killFeed}
          onToggleChat={handleToggleChat}
          onSendChat={handleSendChat}
          onToggleMap={() => setMapOpen((prev) => !prev)}
          onSelectSlot={(idx) => worldRef.current?.selectSlot(idx)}
          onToggleMute={handleToggleMute}
          onToggleVoice={handleToggleVoice}
          onToggleCamera={() => worldRef.current?.toggleCameraMode()}
          onOpenCraft={() => setActiveModal('craft')}
          onOpenLobby={() => setActiveModal('lobby')}
          onOpenOps={() => setActiveModal('ops')}
          onOpenAi={() => setActiveModal('ai')}
          onOpenCasino={() => setActiveModal('casino')}
          onOpenInstructions={() => setActiveModal('instructions')}
          onPause={() => setPhase('paused')}
        />
      )}

      {/* Non-Pausing M-Key Full-Screen Island Map Overlay */}
      {phase === 'playing' && activeModal === 'none' && mapOpen && (
        <MapOverlay
          hud={hud}
          serverName={activeServer.name}
          onClose={() => setMapOpen(false)}
        />
      )}

      {/* Hold-X Emote Radial Wheel */}
      {phase === 'playing' && activeModal === 'none' && emoteWheelOpen && (
        <EmoteRadialWheel
          keyLabel={hud.emoteKeyLabel}
          hoveredEmote={hoveredEmote}
          onHoverEmote={setHoveredEmote}
          onSelectEmote={(emote) => {
            setEmoteWheelOpen(false);
            setHoveredEmote(null);
            worldRef.current?.setEmoteWheelOpen(false);
            worldRef.current?.playEmote(emote);
          }}
          onCancel={() => {
            setEmoteWheelOpen(false);
            setHoveredEmote(null);
            worldRef.current?.setEmoteWheelOpen(false);
          }}
        />
      )}

      {/* Modals */}
      {activeModal === 'craft' && (
        <CraftingModal
          resources={resources}
          onCraft={handleCraft}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'casino' && (
        <CasinoStoreModal
          resources={resources}
          profile={profile}
          onAdjustScrap={handleAdjustScrap}
          onBuyStoreItem={handleBuyStoreItem}
          onRecordCasinoStats={handleRecordCasinoStats}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'instructions' && (
        <CustomInstructionsModal
          config={customInstructions}
          onSave={handleSaveInstructions}
          onVolumePreview={(vols) => worldRef.current?.audio.setVolumes(vols)}
          onTestSound={() => {
            worldRef.current?.audio.unlock();
            worldRef.current?.audio.playShootRifle();
          }}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'ai' && (
        <AiSupportModal
          username={profile.username}
          onOpenInstructions={() => setActiveModal('instructions')}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'lobby' && (
        <ServerLobbyModal
          activeServerId={activeServer.id}
          profile={profile}
          combatMode={customInstructions.combatMode}
          onChangeCombatMode={handleChangeCombatMode}
          onJoinServer={handleJoinServer}
          onClose={() => setActiveModal('none')}
        />
      )}

      {activeModal === 'ops' && (
        <OpsDashboardModal
          profile={profile}
          telemetry={telemetry}
          liveAlerts={liveAlerts}
          unlocked={adminUnlocked}
          godMode={adminGodMode}
          flyMode={adminFlyMode}
          onUnlock={(token) => {
            setAdminToken(token);
            setAdminUnlocked(true);
            sendWs({ type: 'admin:privileges', adminToken: token, flyMode: adminFlyModeRef.current });
          }}
          onLock={() => {
            setAdminUnlocked(false);
            setAdminToken('');
            setAdminGodMode(false);
            setAdminFlyMode(false);
            worldRef.current?.setAdminGodMode(false);
            worldRef.current?.setAdminFlyMode(false);
            sendWs({ type: 'admin:privileges', revoke: true, flyMode: false });
          }}
          onToggleGodMode={() => {
            const next = !adminGodMode;
            setAdminGodMode(next);
            worldRef.current?.setAdminGodMode(next);
          }}
          onToggleFlyMode={() => {
            const next = !adminFlyMode;
            setAdminFlyMode(next);
            worldRef.current?.setAdminFlyMode(next);
            sendWs({ type: 'admin:privileges', adminToken: adminTokenRef.current, flyMode: next });
          }}
          onSpawnItem={(itemId, name, amount, roleHint) => {
            worldRef.current?.adminSpawnItem(itemId, name, amount, roleHint);
          }}
          onSpawnResources={(delta) => {
            worldRef.current?.adminSpawnResources(delta);
          }}
          onUpdateProfile={setProfile}
          onSimulateAntiCheat={() => sendWs({ type: 'anticheat:simulate' })}
          onSubscribeOps={(enabled) => sendWs({ type: 'ops:subscribe', enabled })}
          onClose={() => setActiveModal('none')}
        />
      )}

      {phase === 'paused' && activeModal === 'none' && (
        <PauseModal
          onResume={() => setPhase('playing')}
          onOpenLobby={() => setActiveModal('lobby')}
          onOpenOps={() => setActiveModal('ops')}
          onOpenAi={() => setActiveModal('ai')}
          onOpenCasino={() => setActiveModal('casino')}
          onOpenInstructions={() => setActiveModal('instructions')}
          onQuitToTitle={() => {
            setActiveModal('none');
            setPhase('title');
          }}
        />
      )}

      {phase === 'gameover' && runSummary && (
        <GameOverModal
          summary={runSummary}
          onRespawn={handleStartGame}
          onTitle={() => {
            setRunSummary(null);
            setPhase('title');
          }}
        />
      )}
    </div>
  );
}
