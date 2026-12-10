export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type PlatformType = 'PC';

export type UserRole = 'Survivor' | 'Moderator' | 'Admin';

export type ResourceKey = 'wood' | 'stone' | 'metal' | 'scrap' | 'cloth';

export type ResourceBag = Record<ResourceKey, number>;

export type ToolId =
  | 'rock'
  | 'torch'
  | 'hatchet'
  | 'pickaxe'
  | 'bow'
  | 'rifle'
  | 'building_plan'
  | 'hammer'
  | 'bandage'
  | 'syringe'
  | 'campfire'
  | 'sleeping_bag'
  | 'furnace';

export type BuildingPieceType = 'foundation' | 'wall' | 'doorway' | 'roof' | 'tool_cupboard';

export type BuildingTier = 'twig' | 'wood' | 'stone' | 'metal' | 'armored';

export interface HotbarSlot {
  slot: number;
  itemId: ToolId | null;
  name: string;
  count: number;
  durability?: number;
  maxDurability?: number;
  roleHint?: string;
}

export interface CraftingRecipe {
  id: string;
  resultItemId: ToolId;
  name: string;
  category: 'Tools' | 'Weapons' | 'Building' | 'Medical';
  roleHint: string;
  cost: Partial<ResourceBag>;
  craftTimeSec: number;
  amount: number;
}

export interface BuildingPiece {
  id: string;
  serverId: string;
  ownerId: string;
  ownerName: string;
  type: BuildingPieceType;
  tier: BuildingTier;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  hp: number;
  maxHp: number;
  createdAt: number;
}

export type BiomeId = 'city' | 'forest' | 'desert' | 'snow';

export type EmoteId = 'wave' | 'dance' | 'surrender';

export interface ResourceNodeState {
  id: string;
  kind:
    | 'pine'
    | 'snow_pine'
    | 'cactus'
    | 'stone_ore'
    | 'metal_ore'
    | 'sulfur_ore'
    | 'scrap_barrel'
    | 'loot_crate';
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  respawnAt: number | null;
}

export interface ChatMessage {
  id: string;
  serverId: string;
  senderId: string;
  senderName: string;
  platform: PlatformType;
  text: string;
  ts: number;
  kind?: 'chat' | 'system';
}

export interface KillFeedEntry {
  id: string;
  serverId: string;
  killer: string;
  victim: string;
  weapon: string;
  victimIsPlayer: boolean;
  ts: number;
}

export type CombatRuleset = 'pvp' | 'pve';

export interface MonumentLocation {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  biome: BiomeId;
  discoverRadius: number;
  radLevel: number;
}

export interface ServerShard {
  id: string;
  name: string;
  region: 'NA-West' | 'EU-Central' | 'APAC-Tokyo' | 'NA-East';
  mode: 'Official 1x' | 'Modded 2x' | 'Hardcore' | 'Tournament Arena';
  ruleset?: 'PvP' | 'PvE';
  mapName: string;
  maxPlayers: number;
  activePlayers: number;
  pingMs: number;
  wipeCycle: string;
  crossPlay: PlatformType[];
  antiCheatEnabled: boolean;
  tickRateHz: number;
}

export interface RemotePlayer {
  id: string;
  name: string;
  platform: PlatformType;
  x: number;
  y: number;
  z: number;
  yaw: number;
  activeTool: ToolId;
  hp: number;
  elo: number;
  isSpeaking?: boolean;
  activeEmote?: EmoteId | null;
  emoteExpiresAt?: number;
  lastUpdate: number;
}

export interface UserProfile {
  id: string;
  username: string;
  email: string;
  platform: PlatformType;
  role: UserRole;
  elo: number;
  rankTier: string;
  kills: number;
  deaths: number;
  resourcesGathered: number;
  structuresBuilt: number;
  oauthLinked: boolean;
  mfaEnabled: boolean;
  biometricEnabled: boolean;
  gdprConsentAt: string;
  lastSyncedAt: string;
  arcadeHighScore?: number;
  casinoScrapNet?: number;
}

export interface AntiCheatAlert {
  id: string;
  playerId: string;
  playerName: string;
  serverId: string;
  type: 'SPEED_HACK' | 'FLY_HACK' | 'RAPID_ACTION' | 'REACH_VIOLATION';
  severity: 'LOW' | 'MEDIUM' | 'CRITICAL';
  detail: string;
  timestamp: string;
  resolved: boolean;
}

export interface Tournament {
  id: string;
  name: string;
  format: 'Solo Survival' | 'Duo Raid' | 'Squad Arena 4v4';
  region: string;
  crossPlay: boolean;
  status: 'Registration' | 'Live' | 'Completed';
  prizePool: string;
  round: number;
  maxRounds: number;
  participants: Array<{
    teamName: string;
    platform: PlatformType;
    elo: number;
    score: number;
    eliminated: boolean;
  }>;
}

export interface TelemetryPoint {
  ts: string;
  ccu: number;
  tickRateHz: number;
  latencyP95Ms: number;
  cpuPct: number;
  memMb: number;
  antiCheatFlags: number;
}

export interface BackupSnapshot {
  id: string;
  createdAt: string;
  sizeBytes: number;
  encrypted: boolean;
  algorithm: 'AES-256-GCM';
  buildingsCount: number;
  profilesCount: number;
}

export interface MatchmakingPlayer {
  id: string;
  username: string;
  platform: PlatformType;
  elo: number;
  mode?: CombatRuleset;
  ready: boolean;
}

export interface DayNightState {
  normalizedTime: number; // 0..1 (0.25 = sunrise, 0.5 = noon, 0.75 = sunset, 0/1 = midnight)
  clockLabel: string;
  phaseLabel: 'DAWN' | 'DAY' | 'DUSK' | 'NIGHT';
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  isNight: boolean;
  ambientIntensity: number;
  sunIntensity: number;
}

export interface RunSummary {
  outcome: 'defeat' | 'victory';
  timeSurvivedSec: number;
  resourcesGathered: number;
  structuresBuilt: number;
  hostilesEliminated: number;
  elo: number;
  causeOfDeath?: string;
}

export type GraphicsQualityPreset = 'competitive_fps' | 'balanced_hd' | 'ultra_4k';

export type CameraMode = 'first' | 'third';

export interface KeyBindingsConfig {
  actionFire: string;
  toggleCamera: string;
  moveForward: string;
  moveBackward: string;
  moveLeft: string;
  moveRight: string;
  sprint: string;
  jump: string;
  cycleBuild: string;
  buildMode: string;
  craftingMenu: string;
  voiceChat: string;
  emoteMenu: string;
  mapOverlay: string;
}

export interface CustomInstructionsConfig {
  appStyle: string;
  preferredFramework: string;
  visualTarget: string;
  extraPreferences: string;
  graphicsPreset: GraphicsQualityPreset;
  resolutionScale: number;
  shadowQuality: 'off' | '2k' | '4k';
  fov: number;
  targetFps: 60 | 120 | 144;
  cameraMode: CameraMode;
  combatMode: CombatRuleset;
  masterVolume: number;
  sfxVolume: number;
  ambientVolume: number;
  keyBindings: KeyBindingsConfig;
  updatedAt: string;
}

export interface AdminPrivileges {
  unlocked: boolean;
  godMode: boolean;
  flyMode: boolean;
}

