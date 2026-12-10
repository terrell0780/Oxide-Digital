import type {
  BiomeId,
  BuildingPieceType,
  BuildingTier,
  CombatRuleset,
  CraftingRecipe,
  DayNightState,
  EmoteId,
  HotbarSlot,
  MatchmakingPlayer,
  MonumentLocation,
  ResourceBag,
  ServerShard,
  ToolId,
} from './types';

export const WORLD_RADIUS = 110;
export const PLAYABLE_RADIUS = 88;
export const GRID_SNAP_SIZE = 3.0;
export const MAX_PLAYER_SPEED_MPS = 12.5; // Sprint + slope tolerance

export function biomeAt(x: number, z: number): BiomeId {
  // Central GTA coastal city corridor
  if (Math.abs(x) < 20 && z > -55 && z < 20) {
    return 'city';
  }
  // Northern Arctic Snow Peaks (ARK-style snow biome)
  if (z <= -16) {
    return 'snow';
  }
  // Eastern Scorched Desert Dunes
  if (x >= 16) {
    return 'desert';
  }
  // Western / Southern Lush Redwood Forest
  return 'forest';
}

export function biomeLabel(biome: BiomeId): string {
  switch (biome) {
    case 'city':
      return 'METRO CITY';
    case 'desert':
      return 'SCORCHED DESERT';
    case 'snow':
      return 'ARCTIC SNOW';
    case 'forest':
      return 'REDWOOD FOREST';
  }
}

export function radiationAt(x: number, z: number): number {
  // The Dome (Sphere Tank) Radtown at (0, -48) and Industrial Scrapyard at (-22, -20)
  const domeDist = Math.hypot(x - 0, z + 48);
  const yardDist = Math.hypot(x + 22, z + 20);
  const domeRad = domeDist < 18 ? ((18 - domeDist) / 18) * 26 : 0;
  const yardRad = yardDist < 12 ? ((12 - yardDist) / 12) * 14 : 0;
  return Math.round(Math.max(domeRad, yardRad));
}

export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  // Flat open clearing around player spawn (0, 0) to (12, 12)
  const spawnClear = Math.exp(-(dist * dist) / (2 * 16 * 16));

  // Rolling procedural ridges
  const hill1 = Math.sin(x * 0.045) * Math.cos(z * 0.045) * 3.4;
  const hill2 = Math.sin((x + 35) * 0.09) * Math.sin((z - 20) * 0.08) * 1.3;
  const ridge = Math.max(0, Math.sin(x * 0.03 + z * 0.025)) * 2.2;

  // Monument plateau near (0, -48) — kept level for landmark
  const monDist = Math.hypot(x - 0, z + 48);
  const monFlat = Math.exp(-(monDist * monDist) / (2 * 12 * 12));

  // Coastal GTA-style Boulevard corridor along x in [-6.5, 6.5], z in [-45, 17]
  const inCorridorZ = z > -46 && z < 18;
  const roadEdge = inCorridorZ ? Math.exp(-Math.pow(Math.max(0, Math.abs(x) - 5.4), 2) / 14) : 0;

  // Biome elevation sculpting (smoothly blended outside city corridor)
  const cityMask =
    Math.exp(-Math.pow(Math.max(0, Math.abs(x) - 18), 2) / 60) *
    (z > -56 && z < 20 ? 1 : Math.exp(-Math.pow(Math.min(Math.abs(z + 56), Math.abs(z - 20)), 2) / 60));
  const snowBlend = Math.max(0, Math.min(1, (-z - 18) / 18)) * (1 - cityMask);
  const desertBlend =
    Math.max(0, Math.min(1, (x - 18) / 16)) * Math.max(0, Math.min(1, (z + 20) / 16));

  const snowAlpine = snowBlend * (3.6 + Math.sin(x * 0.075) * 1.35 + Math.cos(z * 0.065) * 0.9);
  const desertDunes = desertBlend * (Math.sin(x * 0.11 + z * 0.05) * 1.55 + 0.55);

  // Island falloff into coastal beach and ocean beyond PLAYABLE_RADIUS
  const coastStart = PLAYABLE_RADIUS - 10;
  let coastDrop = 0;
  if (dist > coastStart) {
    const t = Math.min(1.6, (dist - coastStart) / 26);
    coastDrop = t * t * 7.5;
  }

  const rawHeight =
    (hill1 + hill2 + ridge + 1.4) * (1 - spawnClear * 0.72) * (1 - monFlat * 0.85) +
    monFlat * 1.25 +
    snowAlpine +
    desertDunes;
  const roadFlattened = rawHeight * (1 - roadEdge) + 1.25 * roadEdge;
  return Math.max(-3.8, roadFlattened - coastDrop);
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'craft_hatchet',
    resultItemId: 'hatchet',
    name: 'Stone Hatchet',
    category: 'Tools',
    roleHint: '2.5x Wood Gather',
    cost: { wood: 50, stone: 30 },
    craftTimeSec: 2,
    amount: 1,
  },
  {
    id: 'craft_pickaxe',
    resultItemId: 'pickaxe',
    name: 'Stone Pickaxe',
    category: 'Tools',
    roleHint: '2.5x Ore & Stone',
    cost: { wood: 50, stone: 40 },
    craftTimeSec: 2,
    amount: 1,
  },
  {
    id: 'craft_building_plan',
    resultItemId: 'building_plan',
    name: 'Building Plan',
    category: 'Building',
    roleHint: 'Place Bases',
    cost: { wood: 20 },
    craftTimeSec: 1,
    amount: 1,
  },
  {
    id: 'craft_hammer',
    resultItemId: 'hammer',
    name: 'Building Hammer',
    category: 'Building',
    roleHint: 'Upgrade & Repair',
    cost: { wood: 40, stone: 20 },
    craftTimeSec: 1.5,
    amount: 1,
  },
  {
    id: 'craft_bow',
    resultItemId: 'bow',
    name: 'Hunting Bow',
    category: 'Weapons',
    roleHint: 'Silent Ranged',
    cost: { wood: 80, cloth: 15 },
    craftTimeSec: 3,
    amount: 1,
  },
  {
    id: 'craft_rifle',
    resultItemId: 'rifle',
    name: 'Assault Rifle (AK-47)',
    category: 'Weapons',
    roleHint: 'High-DPS 7.62mm',
    cost: { metal: 80, wood: 60, scrap: 25 },
    craftTimeSec: 4,
    amount: 1,
  },
  {
    id: 'craft_syringe',
    resultItemId: 'syringe',
    name: 'Medical Syringe',
    category: 'Medical',
    roleHint: '+45 HP · -20 RADS',
    cost: { cloth: 15, metal: 10, scrap: 5 },
    craftTimeSec: 2,
    amount: 2,
  },
  {
    id: 'craft_bandage',
    resultItemId: 'bandage',
    name: 'Field Bandage',
    category: 'Medical',
    roleHint: '+35 HP Heal',
    cost: { cloth: 15 },
    craftTimeSec: 1,
    amount: 2,
  },
  {
    id: 'craft_torch',
    resultItemId: 'torch',
    name: 'Rust Torch',
    category: 'Tools',
    roleHint: 'Night Light & Warmth',
    cost: { wood: 30, cloth: 5 },
    craftTimeSec: 1,
    amount: 1,
  },
  {
    id: 'craft_campfire',
    resultItemId: 'campfire',
    name: 'Campfire Kit',
    category: 'Building',
    roleHint: 'Night Warmth & Light',
    cost: { wood: 60, stone: 25 },
    craftTimeSec: 2,
    amount: 1,
  },
  {
    id: 'craft_furnace',
    resultItemId: 'furnace',
    name: 'Stone Furnace',
    category: 'Building',
    roleHint: 'Smelts Metal & Scrap',
    cost: { stone: 75, wood: 50 },
    craftTimeSec: 3,
    amount: 1,
  },
  {
    id: 'craft_sleeping_bag',
    resultItemId: 'sleeping_bag',
    name: 'Sleeping Bag',
    category: 'Building',
    roleHint: 'Sets Respawn Anchor',
    cost: { cloth: 30 },
    craftTimeSec: 2,
    amount: 1,
  },
];

export const BUILDING_PLACE_COST: Record<BuildingPieceType, Partial<ResourceBag>> = {
  foundation: { wood: 30 },
  wall: { wood: 25 },
  doorway: { wood: 25 },
  roof: { wood: 25 },
  tool_cupboard: { wood: 100, stone: 20 },
};

export const BUILDING_TIER_HP: Record<BuildingTier, number> = {
  twig: 50,
  wood: 250,
  stone: 500,
  metal: 1000,
  armored: 2000,
};

export const BUILDING_UPGRADE_ORDER: BuildingTier[] = ['twig', 'wood', 'stone', 'metal', 'armored'];

export const BUILDING_UPGRADE_COST: Record<BuildingTier, Partial<ResourceBag>> = {
  twig: { wood: 20 },
  wood: { wood: 60 },
  stone: { stone: 80 },
  metal: { metal: 100 },
  armored: { metal: 150, scrap: 30 },
};

export function canAfford(bag: ResourceBag, cost: Partial<ResourceBag>): boolean {
  for (const [k, amount] of Object.entries(cost)) {
    const key = k as keyof ResourceBag;
    if ((bag[key] ?? 0) < (amount ?? 0)) {
      return false;
    }
  }
  return true;
}

export function deductResources(bag: ResourceBag, cost: Partial<ResourceBag>): ResourceBag | null {
  if (!canAfford(bag, cost)) return null;
  const next: ResourceBag = { ...bag };
  for (const [k, amount] of Object.entries(cost)) {
    const key = k as keyof ResourceBag;
    next[key] = Math.max(0, (next[key] ?? 0) - (amount ?? 0));
  }
  return next;
}

export function canCraft(bag: ResourceBag, recipe: CraftingRecipe): boolean {
  return canAfford(bag, recipe.cost);
}

export function applyCraft(
  bag: ResourceBag,
  recipe: CraftingRecipe
): { ok: true; nextBag: ResourceBag; craftedItem: ToolId; amount: number } | { ok: false } {
  const nextBag = deductResources(bag, recipe.cost);
  if (!nextBag) return { ok: false };
  return {
    ok: true,
    nextBag,
    craftedItem: recipe.resultItemId,
    amount: recipe.amount,
  };
}

export function nextBuildingTier(current: BuildingTier): BuildingTier | null {
  const idx = BUILDING_UPGRADE_ORDER.indexOf(current);
  if (idx < 0 || idx >= BUILDING_UPGRADE_ORDER.length - 1) return null;
  return BUILDING_UPGRADE_ORDER[idx + 1];
}

export function snapBuildingPosition(
  rawX: number,
  rawZ: number,
  pieceType: BuildingPieceType,
  playerYaw: number
): { x: number; y: number; z: number; rotationY: number } {
  const gx = Math.round(rawX / GRID_SNAP_SIZE) * GRID_SNAP_SIZE || 0;
  const gz = Math.round(rawZ / GRID_SNAP_SIZE) * GRID_SNAP_SIZE || 0;
  const baseGround = groundHeightAt(gx, gz);
  const cardinalYaw = Math.round(playerYaw / (Math.PI / 2)) * (Math.PI / 2) || 0;

  if (pieceType === 'foundation') {
    return { x: gx, y: baseGround + 0.35, z: gz, rotationY: 0 };
  }
  if (pieceType === 'wall' || pieceType === 'doorway') {
    const half = GRID_SNAP_SIZE / 2;
    const offsetX = Math.sin(cardinalYaw) * half;
    const offsetZ = Math.cos(cardinalYaw) * half;
    return {
      x: gx - offsetX,
      y: baseGround + 0.55,
      z: gz - offsetZ,
      rotationY: cardinalYaw,
    };
  }
  if (pieceType === 'roof') {
    return { x: gx, y: baseGround + 3.25, z: gz, rotationY: cardinalYaw };
  }
  // tool_cupboard
  return { x: gx, y: baseGround + 0.55, z: gz, rotationY: cardinalYaw };
}

export function calculateEloDelta(winnerElo: number, loserElo: number, kFactor = 32): number {
  const expected = 1 / (1 + Math.pow(10, (loserElo - winnerElo) / 400));
  return Math.max(1, Math.round(kFactor * (1 - expected)));
}

export function getRankTier(elo: number): string {
  if (elo >= 2100) return 'Apex Raider';
  if (elo >= 1800) return 'Obsidian';
  if (elo >= 1500) return 'Armored';
  if (elo >= 1250) return 'Sheet Metal';
  if (elo >= 1000) return 'Stonewright';
  return 'Wastelander';
}

export function validateMovementAntiCheat(
  prev: { x: number; y: number; z: number; ts: number },
  next: { x: number; y: number; z: number; ts: number },
  bypassForAdminFly = false
): { valid: boolean; violation?: 'SPEED_HACK' | 'FLY_HACK'; measuredSpeed: number } {
  const dtSec = Math.max(0.05, (next.ts - prev.ts) / 1000);
  const horizDist = Math.hypot(next.x - prev.x, next.z - prev.z);
  const measuredSpeed = horizDist / dtSec;

  if (bypassForAdminFly) {
    return { valid: true, measuredSpeed };
  }

  if (measuredSpeed > MAX_PLAYER_SPEED_MPS * 1.45 && horizDist > 2.2) {
    return { valid: false, violation: 'SPEED_HACK', measuredSpeed };
  }

  const expectedFloor = groundHeightAt(next.x, next.z);
  if (next.y - expectedFloor > 14) {
    return { valid: false, violation: 'FLY_HACK', measuredSpeed };
  }

  return { valid: true, measuredSpeed };
}

export function validateActionRate(lastActionMs: number, nowMs: number, minIntervalMs: number): boolean {
  return nowMs - lastActionMs >= minIntervalMs;
}

export function calculateDayNightState(worldTimeSec: number, cycleDurationSec = 240): DayNightState {
  // Start default world at mid-morning (0.34) for vivid warm sunlight on spawn
  const normalizedTime = ((worldTimeSec / cycleDurationSec) % 1 + 1) % 1;
  const totalMinutes = Math.floor(normalizedTime * 24 * 60);
  const hh = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const mm = (totalMinutes % 60).toString().padStart(2, '0');

  // Sun angle: 0.25 = sunrise (0 deg), 0.5 = noon (72 deg), 0.75 = sunset (0 deg), 0/1 = midnight (-65 deg)
  const angleRad = (normalizedTime - 0.25) * Math.PI * 2;
  const sunElevationDeg = Math.sin(angleRad) * 68;
  const sunAzimuthDeg = (normalizedTime * 360 + 115) % 360;
  const isNight = sunElevationDeg < 2;

  let phaseLabel: DayNightState['phaseLabel'] = 'DAY';
  if (sunElevationDeg < -6) phaseLabel = 'NIGHT';
  else if (normalizedTime >= 0.2 && normalizedTime < 0.32) phaseLabel = 'DAWN';
  else if (normalizedTime >= 0.68 && normalizedTime < 0.8) phaseLabel = 'DUSK';

  const dayFactor = Math.max(0, Math.min(1, (sunElevationDeg + 8) / 42));
  const ambientIntensity = 0.24 + dayFactor * 0.56;
  const sunIntensity = Math.max(0.18, dayFactor * 2.1);

  return {
    normalizedTime,
    clockLabel: `${hh}:${mm}`,
    phaseLabel,
    sunElevationDeg,
    sunAzimuthDeg,
    isNight,
    ambientIntensity,
    sunIntensity,
  };
}

export interface EmoteOption {
  id: EmoteId;
  label: string;
  hint: string;
  angleDeg: number;
  durationSec: number;
}

export const EMOTE_OPTIONS: EmoteOption[] = [
  { id: 'wave', label: 'Wave', hint: 'Friendly salute', angleDeg: -90, durationSec: 2.8 },
  { id: 'dance', label: 'Dance', hint: 'Victory groove', angleDeg: 30, durationSec: 4.0 },
  { id: 'surrender', label: 'Surrender', hint: 'Hands up', angleDeg: 150, durationSec: 3.4 },
];

export function pickRadialEmote(
  dx: number,
  dy: number,
  deadzonePx = 22
): EmoteId | null {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
  if (Math.hypot(dx, dy) < deadzonePx) return null;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (deg >= -150 && deg < -30) return 'wave';
  if (deg >= -30 && deg < 90) return 'dance';
  return 'surrender';
}

export interface EmotePose {
  leftArmX: number;
  leftArmZ: number;
  rightArmX: number;
  rightArmZ: number;
  leftLegX: number;
  rightLegX: number;
  bodyYOffset: number;
  bodyYawOffset: number;
}

export function computeEmotePose(emote: EmoteId, elapsedSec: number): EmotePose {
  const t = Math.max(0, elapsedSec);
  if (emote === 'wave') {
    return {
      leftArmX: 0,
      leftArmZ: -0.14,
      rightArmX: -0.1,
      rightArmZ: 2.65 + Math.sin(t * 9) * 0.42,
      leftLegX: 0,
      rightLegX: 0,
      bodyYOffset: Math.abs(Math.sin(t * 3.2)) * 0.03,
      bodyYawOffset: 0.14 + Math.sin(t * 2.8) * 0.1,
    };
  }
  if (emote === 'dance') {
    return {
      leftArmX: Math.cos(t * 7) * 0.5,
      leftArmZ: -1.6 + Math.sin(t * 7) * 0.85,
      rightArmX: -Math.cos(t * 7) * 0.5,
      rightArmZ: 1.6 + Math.sin(t * 7) * 0.85,
      leftLegX: Math.sin(t * 7) * 0.48,
      rightLegX: -Math.sin(t * 7) * 0.48,
      bodyYOffset: Math.abs(Math.sin(t * 7)) * 0.14,
      bodyYawOffset: Math.sin(t * 3.5) * 0.38,
    };
  }
  // surrender
  return {
    leftArmX: 0.22,
    leftArmZ: -2.75,
    rightArmX: 0.22,
    rightArmZ: 2.75,
    leftLegX: 0.12,
    rightLegX: -0.08,
    bodyYOffset: -0.14,
    bodyYawOffset: Math.sin(t * 2.5) * 0.07,
  };
}

export function stepHotbarIndex(currentIndex: number, wheelDeltaY: number, slotCount = 6): number {
  if (slotCount <= 0) return 0;
  const safeCurrent = ((Math.trunc(currentIndex) % slotCount) + slotCount) % slotCount;
  if (!Number.isFinite(wheelDeltaY) || wheelDeltaY === 0) {
    return safeCurrent;
  }
  const dir = wheelDeltaY > 0 ? 1 : -1;
  return (safeCurrent + dir + slotCount) % slotCount;
}

export function adjustThirdPersonZoom(
  currentDist: number,
  wheelDeltaY: number,
  minDist = 2.4,
  maxDist = 7.2
): number {
  const safeCurrent = Number.isFinite(currentDist)
    ? Math.max(minDist, Math.min(maxDist, currentDist))
    : 3.9;
  if (!Number.isFinite(wheelDeltaY) || wheelDeltaY === 0) {
    return Number(safeCurrent.toFixed(2));
  }
  const step = Math.sign(wheelDeltaY) * 0.45;
  return Number(Math.max(minDist, Math.min(maxDist, safeCurrent + step)).toFixed(2));
}

export function computeDynamicFov(
  baseFov: number,
  isSprinting: boolean,
  isPrecisionAim = false
): number {
  const safeBase = Number.isFinite(baseFov) ? baseFov : 75;
  const offset = (isSprinting ? 5.5 : 0) + (isPrecisionAim ? -6.0 : 0);
  return Math.max(55, Math.min(115, safeBase + offset));
}

export interface AdminSpawnItemSpec {
  itemId: ToolId;
  name: string;
  category: 'Weapons' | 'Tools' | 'Building' | 'Medical';
  roleHint: string;
  defaultAmount: number;
}

export const ADMIN_SPAWNABLE_ITEMS: AdminSpawnItemSpec[] = [
  { itemId: 'rifle', name: 'Assault Rifle (AK-47)', category: 'Weapons', roleHint: 'High-DPS 7.62mm', defaultAmount: 1 },
  { itemId: 'bow', name: 'Hunting Bow', category: 'Weapons', roleHint: 'Silent Ranged', defaultAmount: 1 },
  { itemId: 'hatchet', name: 'Stone Hatchet', category: 'Tools', roleHint: '2.5x Wood Gather', defaultAmount: 1 },
  { itemId: 'pickaxe', name: 'Stone Pickaxe', category: 'Tools', roleHint: '2.5x Ore & Stone', defaultAmount: 1 },
  { itemId: 'rock', name: 'Starter Rock', category: 'Tools', roleHint: 'Utility Melee', defaultAmount: 1 },
  { itemId: 'torch', name: 'Rust Torch', category: 'Tools', roleHint: 'Night Light & Warmth', defaultAmount: 1 },
  { itemId: 'building_plan', name: 'Building Plan', category: 'Building', roleHint: 'Place Bases', defaultAmount: 1 },
  { itemId: 'hammer', name: 'Building Hammer', category: 'Building', roleHint: 'Upgrade & Repair', defaultAmount: 1 },
  { itemId: 'campfire', name: 'Campfire Kit', category: 'Building', roleHint: 'Night Warmth & Light', defaultAmount: 1 },
  { itemId: 'furnace', name: 'Stone Furnace', category: 'Building', roleHint: 'Smelts Metal & Scrap', defaultAmount: 1 },
  { itemId: 'sleeping_bag', name: 'Sleeping Bag', category: 'Building', roleHint: 'Sets Respawn Anchor', defaultAmount: 1 },
  { itemId: 'syringe', name: 'Medical Syringe', category: 'Medical', roleHint: '+45 HP · -20 RADS', defaultAmount: 5 },
  { itemId: 'bandage', name: 'Field Bandage', category: 'Medical', roleHint: '+35 HP Heal', defaultAmount: 5 },
];

export function grantSpawnedItemToHotbar(
  hotbar: HotbarSlot[],
  activeSlotIndex: number,
  spec: { itemId: ToolId; name: string; roleHint: string },
  amount: number
): { nextHotbar: HotbarSlot[]; targetSlotIndex: number } {
  const safeAmount = Math.max(1, Math.floor(amount));
  const nextHotbar = hotbar.map((slot) => ({ ...slot }));

  const existingIdx = nextHotbar.findIndex((s) => s.itemId === spec.itemId);
  if (existingIdx >= 0) {
    nextHotbar[existingIdx].count += safeAmount;
    return { nextHotbar, targetSlotIndex: existingIdx };
  }

  const emptyIdx = nextHotbar.findIndex((s) => !s.itemId);
  if (emptyIdx >= 0) {
    nextHotbar[emptyIdx] = {
      slot: emptyIdx,
      itemId: spec.itemId,
      name: spec.name,
      count: safeAmount,
      roleHint: spec.roleHint,
    };
    return { nextHotbar, targetSlotIndex: emptyIdx };
  }

  const clampedActive =
    nextHotbar.length > 0
      ? Math.max(0, Math.min(nextHotbar.length - 1, activeSlotIndex))
      : 0;
  if (nextHotbar.length > 0) {
    nextHotbar[clampedActive] = {
      slot: clampedActive,
      itemId: spec.itemId,
      name: spec.name,
      count: safeAmount,
      roleHint: spec.roleHint,
    };
  }
  return { nextHotbar, targetSlotIndex: clampedActive };
}

export const ISLAND_MONUMENTS: MonumentLocation[] = [
  {
    id: 'metro-boulevard',
    name: 'Metro Boulevard',
    subtitle: 'GTA Coastal Highway · Vehicles & Supply Crates',
    x: 0,
    z: 8,
    biome: 'city',
    discoverRadius: 28,
    radLevel: 0,
  },
  {
    id: 'the-dome',
    name: 'The Dome (Sphere Tank)',
    subtitle: 'Rust Monument · High-Tier Military Loot & RADS',
    x: 0,
    z: -48,
    biome: 'city',
    discoverRadius: 24,
    radLevel: 26,
  },
  {
    id: 'radtown-relay',
    name: 'Radtown Relay & Scrapyard',
    subtitle: 'Industrial Radio Tower · Scrap Barrels & RADS',
    x: -24,
    z: -20,
    biome: 'snow',
    discoverRadius: 20,
    radLevel: 14,
  },
  {
    id: 'glacial-peaks',
    name: 'Arctic Glacial Peaks',
    subtitle: 'Northern Snow Ridge · Rich Metal & Pine Timber',
    x: -34,
    z: -36,
    biome: 'snow',
    discoverRadius: 24,
    radLevel: 0,
  },
  {
    id: 'sandstone-mesas',
    name: 'Scorched Canyon Mesas',
    subtitle: 'Eastern Desert · Sulfur Nodes & Cacti',
    x: 35,
    z: 6,
    biome: 'desert',
    discoverRadius: 24,
    radLevel: 0,
  },
  {
    id: 'redwood-forest',
    name: 'Redwood Timberlands',
    subtitle: 'Southern Forest · Dense Pine & Base Plots',
    x: -30,
    z: 30,
    biome: 'forest',
    discoverRadius: 24,
    radLevel: 0,
  },
];

export function worldToMapPercent(x: number, z: number): { leftPct: number; topPct: number } {
  const span = WORLD_RADIUS * 2;
  const clampPct = (v: number) => Math.max(0, Math.min(100, Number(v.toFixed(2))));
  return {
    leftPct: clampPct(((x + WORLD_RADIUS) / span) * 100),
    topPct: clampPct(((z + WORLD_RADIUS) / span) * 100),
  };
}

export function gridCoordAt(x: number, z: number): string {
  const cols = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const rows = ['1', '2', '3', '4', '5', '6', '7', '8'];
  const span = WORLD_RADIUS * 2;
  const colIdx = Math.max(0, Math.min(7, Math.floor(((x + WORLD_RADIUS) / span) * 8)));
  const rowIdx = Math.max(0, Math.min(7, Math.floor(((z + WORLD_RADIUS) / span) * 8)));
  return `${cols[colIdx]}${rows[rowIdx]}`;
}

export function filterMatchmakingQueue(
  queue: MatchmakingPlayer[],
  modeFilter: 'all' | CombatRuleset
): MatchmakingPlayer[] {
  if (modeFilter === 'all') return queue;
  return queue.filter((player) => (player.mode ?? 'pvp') === modeFilter);
}

export function pickBestShardForMatchmaking(
  servers: ServerShard[],
  mode: CombatRuleset
): ServerShard | null {
  const wantRuleset = mode === 'pve' ? 'PvE' : 'PvP';
  const candidates = servers.filter((srv) => (srv.ruleset ?? 'PvP') === wantRuleset);
  const pool = candidates.length > 0 ? candidates : servers;
  if (pool.length === 0) return null;
  return [...pool].sort((a, b) => a.pingMs - b.pingMs)[0];
}

export interface IslandSpawnPoint {
  id: string;
  label: string;
  biome: BiomeId;
  x: number;
  z: number;
  yaw: number;
}

export const ISLAND_SPAWN_POINTS: IslandSpawnPoint[] = [
  { id: 'metro-south', label: 'Metro Boulevard South', biome: 'city', x: 0, z: 8, yaw: 0 },
  { id: 'metro-north', label: 'Metro Boulevard North', biome: 'city', x: 0, z: -28, yaw: Math.PI },
  { id: 'forest-clearing', label: 'Redwood Clearing', biome: 'forest', x: -12, z: 24, yaw: Math.atan2(-12, 24) },
  { id: 'forest-ridge', label: 'Redwood West Ridge', biome: 'forest', x: -20, z: 38, yaw: Math.atan2(-20, 38) },
  { id: 'forest-beach', label: 'Redwood South Bluffs', biome: 'forest', x: -14, z: 54, yaw: Math.atan2(-14, 54) },
  { id: 'desert-rim', label: 'Scorched Desert Rim', biome: 'desert', x: 26, z: 16, yaw: Math.atan2(26, 16) },
  { id: 'desert-dunes', label: 'Scorched East Dunes', biome: 'desert', x: 54, z: 24, yaw: Math.atan2(54, 24) },
  { id: 'snow-foothills', label: 'Arctic Snow Foothills', biome: 'snow', x: -24, z: -48, yaw: Math.atan2(-24, -48) },
  { id: 'snow-glacier', label: 'Arctic Glacier Pass', biome: 'snow', x: 34, z: -28, yaw: Math.atan2(34, -28) },
  { id: 'snow-east', label: 'Northeast Alpine Coast', biome: 'snow', x: 52, z: -18, yaw: Math.atan2(52, -18) },
];

export function pickRandomIslandSpawn(randFn: () => number = Math.random): {
  id: string;
  label: string;
  biome: BiomeId;
  x: number;
  y: number;
  z: number;
  yaw: number;
} {
  const idx = Math.min(
    ISLAND_SPAWN_POINTS.length - 1,
    Math.max(0, Math.floor(randFn() * ISLAND_SPAWN_POINTS.length))
  );
  const base = ISLAND_SPAWN_POINTS[idx];
  const jitterX = (randFn() - 0.5) * 2.4;
  const jitterZ = (randFn() - 0.5) * 2.4;
  const x = Number((base.x + jitterX).toFixed(2));
  const z = Number((base.z + jitterZ).toFixed(2));
  const y = Number(groundHeightAt(x, z).toFixed(2));
  return {
    id: base.id,
    label: base.label,
    biome: biomeAt(x, z),
    x,
    y,
    z,
    yaw: base.yaw,
  };
}





