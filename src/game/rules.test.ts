import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_SPAWNABLE_ITEMS,
  CRAFTING_RECIPES,
  adjustThirdPersonZoom,
  applyCraft,
  biomeAt,
  biomeLabel,
  calculateDayNightState,
  calculateEloDelta,
  canCraft,
  ISLAND_SPAWN_POINTS,
  computeDynamicFov,
  computeEmotePose,
  filterMatchmakingQueue,
  getRankTier,
  grantSpawnedItemToHotbar,
  groundHeightAt,
  nextBuildingTier,
  pickBestShardForMatchmaking,
  pickRadialEmote,
  pickRandomIslandSpawn,
  radiationAt,
  snapBuildingPosition,
  stepHotbarIndex,
  validateActionRate,
  validateMovementAntiCheat,
} from './rules';
import type { HotbarSlot, ResourceBag } from './types';
import {
  STORE_ITEMS,
  calculateWheelPayout,
  canBuyStoreItem,
  resolveWheelSector,
  scoreBlackjackHand,
  stepWheelPhysics,
} from './casinoStore';
import {
  DEFAULT_CUSTOM_INSTRUCTIONS,
  buildInstructionsPromptBlock,
  computeAudioGains,
  computeRenderSettings,
} from './customInstructions';

test('groundHeightAt returns finite elevation and flat spawn clearing', () => {
  const hSpawn = groundHeightAt(0, 0);
  const hEdge = groundHeightAt(105, 0);
  assert.equal(Number.isFinite(hSpawn), true);
  assert.equal(hSpawn > hEdge, true);
  assert.equal(hEdge < 0, true);
});

test('crafting checks and deducts resources properly', () => {
  const hatchet = CRAFTING_RECIPES.find((r) => r.id === 'craft_hatchet')!;
  const poorBag: ResourceBag = { wood: 10, stone: 10, metal: 0, scrap: 0, cloth: 0 };
  assert.equal(canCraft(poorBag, hatchet), false);
  assert.equal(applyCraft(poorBag, hatchet).ok, false);

  const richBag: ResourceBag = { wood: 100, stone: 50, metal: 0, scrap: 0, cloth: 0 };
  assert.equal(canCraft(richBag, hatchet), true);
  const res = applyCraft(richBag, hatchet);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.nextBag.wood, 50);
    assert.equal(res.nextBag.stone, 20);
    assert.equal(res.craftedItem, 'hatchet');
  }
});

test('building snap and tier upgrade progression follow survival hierarchy', () => {
  const snapped = snapBuildingPosition(4.3, -5.8, 'foundation', 0);
  assert.equal(Math.abs(snapped.x % 3), 0);
  assert.equal(Math.abs(snapped.z % 3), 0);
  assert.equal(nextBuildingTier('twig'), 'wood');
  assert.equal(nextBuildingTier('wood'), 'stone');
  assert.equal(nextBuildingTier('stone'), 'metal');
  assert.equal(nextBuildingTier('metal'), 'armored');
  assert.equal(nextBuildingTier('armored'), null);
});

test('anti-cheat flags speedhack, flyhack, and rapid action violations', () => {
  const validMove = validateMovementAntiCheat(
    { x: 0, y: 1, z: 0, ts: 1000 },
    { x: 3, y: 1, z: 0, ts: 1500 }
  );
  assert.equal(validMove.valid, true);

  const speedHack = validateMovementAntiCheat(
    { x: 0, y: 1, z: 0, ts: 1000 },
    { x: 45, y: 1, z: 0, ts: 1500 }
  );
  assert.equal(speedHack.valid, false);
  assert.equal(speedHack.violation, 'SPEED_HACK');

  const flyHack = validateMovementAntiCheat(
    { x: 0, y: 1, z: 0, ts: 1000 },
    { x: 0, y: 40, z: 0, ts: 1500 }
  );
  assert.equal(flyHack.valid, false);
  assert.equal(flyHack.violation, 'FLY_HACK');

  assert.equal(validateActionRate(1000, 1100, 220), false);
  assert.equal(validateActionRate(1000, 1300, 220), true);
});

test('day-night cycle and ELO calculations produce valid bounds', () => {
  const noon = calculateDayNightState(120, 240);
  assert.equal(noon.phaseLabel, 'DAY');
  assert.equal(noon.isNight, false);
  assert.equal(noon.clockLabel, '12:00');

  const midnight = calculateDayNightState(0, 240);
  assert.equal(midnight.isNight, true);
  assert.equal(midnight.phaseLabel, 'NIGHT');

  const delta = calculateEloDelta(1200, 1400);
  assert.equal(delta > 16, true);
  assert.equal(getRankTier(2150), 'Apex Raider');
});

test('casino wheel physics decelerates smoothly and calculates exact payouts', () => {
  const step1 = stepWheelPhysics(0, 10, 0.05);
  assert.equal(step1.angle > 0, true);
  assert.equal(step1.velocity < 10, true);
  assert.equal(step1.stopped, false);

  const sector0 = resolveWheelSector(0);
  assert.equal(sector0.multiplier, 1);

  const payout = calculateWheelPayout({ 1: 10, 5: 20 }, 5);
  assert.equal(payout.totalWagered, 30);
  assert.equal(payout.totalReturn, 120); // 20 * (5 + 1)
  assert.equal(payout.netProfit, 90);
});

test('blackjack scoring handles soft aces and store purchase checks scrap', () => {
  const soft = scoreBlackjackHand([
    { rank: 'A', suit: '♠', value: 11 },
    { rank: '9', suit: '♥', value: 9 },
  ]);
  assert.equal(soft, 20);

  const adjusted = scoreBlackjackHand([
    { rank: 'A', suit: '♠', value: 11 },
    { rank: '9', suit: '♥', value: 9 },
    { rank: '5', suit: '♣', value: 5 },
  ]);
  assert.equal(adjusted, 15);

  const arKit = STORE_ITEMS.find((i) => i.id === 'store_salvaged_ar')!;
  assert.equal(canBuyStoreItem(50, arKit), false);
  assert.equal(canBuyStoreItem(100, arKit), true);
});

test('custom instructions and 4K/high-FPS render settings scale properly', () => {
  const sw = computeRenderSettings(DEFAULT_CUSTOM_INSTRUCTIONS, 2, true);
  assert.equal(sw.pixelRatio, 1);
  assert.equal(sw.shadowsEnabled, false);

  const hw4k = computeRenderSettings(
    { graphicsPreset: 'ultra_4k', resolutionScale: 1.5, shadowQuality: '4k', fov: 85 },
    2,
    false
  );
  assert.equal(hw4k.pixelRatio, 2.5);
  assert.equal(hw4k.shadowsEnabled, true);
  assert.equal(hw4k.shadowMapSize, 4096);
  assert.equal(hw4k.fov, 85);

  const hwFps = computeRenderSettings(
    { graphicsPreset: 'competitive_fps', resolutionScale: 1.0, shadowQuality: 'off', fov: 95 },
    2,
    false
  );
  assert.equal(hwFps.shadowsEnabled, false);
  assert.equal(hwFps.pixelRatio <= 1.35, true);

  const promptBlock = buildInstructionsPromptBlock(DEFAULT_CUSTOM_INSTRUCTIONS);
  assert.equal(promptBlock.includes('4K UHD'), true);
  assert.equal(promptBlock.includes('third person'), true);
});

test('key bindings default E to fire/crates, F to 1st/3rd camera, and flatten GTA road corridor', () => {
  assert.equal(DEFAULT_CUSTOM_INSTRUCTIONS.cameraMode, 'third');
  assert.equal(DEFAULT_CUSTOM_INSTRUCTIONS.keyBindings.actionFire, 'KeyE');
  assert.equal(DEFAULT_CUSTOM_INSTRUCTIONS.keyBindings.toggleCamera, 'KeyF');

  const hRoadA = groundHeightAt(0, 8);
  const hRoadB = groundHeightAt(2, -25);
  assert.equal(Math.abs(hRoadA - hRoadB) < 0.05, true);
});

test('biomeAt classifies metro city, arctic snow, scorched desert, and redwood forest accurately', () => {
  assert.equal(biomeAt(0, 0), 'city');
  assert.equal(biomeLabel('city'), 'METRO CITY');

  assert.equal(biomeAt(-34, -36), 'snow');
  assert.equal(biomeLabel('snow'), 'ARCTIC SNOW');

  assert.equal(biomeAt(35, 6), 'desert');
  assert.equal(biomeLabel('desert'), 'SCORCHED DESERT');

  assert.equal(biomeAt(-35, 18), 'forest');
  assert.equal(biomeLabel('forest'), 'REDWOOD FOREST');

  const snowPeak = groundHeightAt(-34, -36);
  const cityGround = groundHeightAt(0, 8);
  assert.equal(snowPeak > cityGround, true);
});

test('Rust radiation zones peak around The Dome and Rust recipes deduct accurately', () => {
  assert.equal(radiationAt(0, 8), 0);
  assert.equal(radiationAt(0, -48) >= 24, true);

  const syringe = CRAFTING_RECIPES.find((r) => r.id === 'craft_syringe')!;
  const bag = CRAFTING_RECIPES.find((r) => r.id === 'craft_sleeping_bag')!;
  const furnace = CRAFTING_RECIPES.find((r) => r.id === 'craft_furnace')!;
  assert.ok(syringe && bag && furnace);

  const inv: ResourceBag = { wood: 100, stone: 100, metal: 30, scrap: 15, cloth: 50 };
  const craftedSyr = applyCraft(inv, syringe);
  assert.equal(craftedSyr.ok, true);
  if (craftedSyr.ok) {
    assert.equal(craftedSyr.craftedItem, 'syringe');
    assert.equal(craftedSyr.amount, 2);
  }
});

test('computeAudioGains clamps volumes cleanly and zeroes output when muted', () => {
  const normal = computeAudioGains({ masterVolume: 0.75, sfxVolume: 1.4, ambientVolume: -0.2 }, false);
  assert.equal(normal.masterGain, 0.75);
  assert.equal(normal.sfxGain, 1);
  assert.equal(normal.ambientGain, 0);

  const muted = computeAudioGains({ masterVolume: 0.9, sfxVolume: 0.8, ambientVolume: 0.7 }, true);
  assert.equal(muted.masterGain, 0);
  assert.equal(muted.sfxGain, 0);
  assert.equal(muted.ambientGain, 0);
});

test('pickRadialEmote maps deadzone and 3 radial sectors cleanly and computeEmotePose animates limbs', () => {
  assert.equal(pickRadialEmote(0, 0), null);
  assert.equal(pickRadialEmote(5, -8), null);
  assert.equal(pickRadialEmote(0, -80), 'wave');
  assert.equal(pickRadialEmote(75, 45), 'dance');
  assert.equal(pickRadialEmote(-75, 45), 'surrender');

  const wavePoseA = computeEmotePose('wave', 0.1);
  const wavePoseB = computeEmotePose('wave', 0.35);
  assert.equal(wavePoseA.rightArmZ > 2.0, true);
  assert.notEqual(wavePoseA.rightArmZ, wavePoseB.rightArmZ);

  const surrenderPose = computeEmotePose('surrender', 0.5);
  assert.equal(surrenderPose.leftArmZ < -2.4, true);
  assert.equal(surrenderPose.rightArmZ > 2.4, true);
  assert.equal(surrenderPose.bodyYOffset < 0, true);

  const dancePose = computeEmotePose('dance', 0.22);
  assert.equal(dancePose.bodyYOffset > 0, true);
  assert.notEqual(dancePose.leftLegX, dancePose.rightLegX);
});

test('wheel scroll cycles hotbar slots, clamps 3rd-person zoom, and adjusts dynamic FOV', () => {
  assert.equal(stepHotbarIndex(0, 100, 6), 1);
  assert.equal(stepHotbarIndex(5, 100, 6), 0);
  assert.equal(stepHotbarIndex(0, -100, 6), 5);
  assert.equal(stepHotbarIndex(3, 0, 6), 3);

  assert.equal(adjustThirdPersonZoom(3.9, -120), 3.45);
  assert.equal(adjustThirdPersonZoom(3.9, 120), 4.35);
  assert.equal(adjustThirdPersonZoom(2.5, -120), 2.4);
  assert.equal(adjustThirdPersonZoom(7.0, 120), 7.2);

  assert.equal(computeDynamicFov(75, false, false), 75);
  assert.equal(computeDynamicFov(75, true, false), 80.5);
  assert.equal(computeDynamicFov(75, false, true), 69);
});

test('admin fly bypasses movement anti-cheat and admin item spawner fills or stacks hotbar cleanly', () => {
  const adminFlight = validateMovementAntiCheat(
    { x: 0, y: 1, z: 0, ts: 1000 },
    { x: 20, y: 55, z: 0, ts: 1500 },
    true
  );
  assert.equal(adminFlight.valid, true);

  const slots: HotbarSlot[] = [
    { slot: 0, itemId: 'rifle', name: 'Assault Rifle (AK-47)', count: 1 },
    { slot: 1, itemId: null, name: 'Empty', count: 0 },
    { slot: 2, itemId: 'hammer', name: 'Hammer', count: 1 },
  ];

  const syringeSpec = ADMIN_SPAWNABLE_ITEMS.find((i) => i.itemId === 'syringe')!;
  const spawned = grantSpawnedItemToHotbar(slots, 0, syringeSpec, 5);
  assert.equal(spawned.targetSlotIndex, 1);
  assert.equal(spawned.nextHotbar[1].itemId, 'syringe');
  assert.equal(spawned.nextHotbar[1].count, 5);

  const stacked = grantSpawnedItemToHotbar(spawned.nextHotbar, 0, syringeSpec, 3);
  assert.equal(stacked.targetSlotIndex, 1);
  assert.equal(stacked.nextHotbar[1].count, 8);
});

test('PvE matchmaking filters queue by mode and selects lowest-ping PvE shard', () => {
  const queue = [
    { id: '1', username: 'Kael', platform: 'PC' as const, elo: 2100, mode: 'pvp' as const, ready: true },
    { id: '2', username: 'Nova', platform: 'PC' as const, elo: 1580, mode: 'pve' as const, ready: true },
    { id: '3', username: 'Legacy', platform: 'PC' as const, elo: 1400, ready: false },
  ];

  const pveOnly = filterMatchmakingQueue(queue, 'pve');
  assert.equal(pveOnly.length, 1);
  assert.equal(pveOnly[0].id, '2');

  const pvpOnly = filterMatchmakingQueue(queue, 'pvp');
  assert.equal(pvpOnly.length, 2);

  const shards = [
    {
      id: 'na-west-1',
      name: 'PvP High',
      region: 'NA-West' as const,
      mode: 'Official 1x' as const,
      ruleset: 'PvP' as const,
      mapName: 'Island',
      maxPlayers: 100,
      activePlayers: 50,
      pingMs: 18,
      wipeCycle: 'Weekly',
      crossPlay: ['PC' as const],
      antiCheatEnabled: true,
      tickRateHz: 60,
    },
    {
      id: 'na-pve-1',
      name: 'PvE Sanctuary',
      region: 'NA-West' as const,
      mode: 'Official 1x' as const,
      ruleset: 'PvE' as const,
      mapName: 'Island',
      maxPlayers: 100,
      activePlayers: 40,
      pingMs: 24,
      wipeCycle: 'Monthly',
      crossPlay: ['PC' as const],
      antiCheatEnabled: true,
      tickRateHz: 60,
    },
  ];

  assert.equal(pickBestShardForMatchmaking(shards, 'pve')?.id, 'na-pve-1');
  assert.equal(pickBestShardForMatchmaking(shards, 'pvp')?.id, 'na-west-1');
});

test('pickRandomIslandSpawn returns safe open locations across multiple biomes', () => {
  const seenIds = new Set<string>();
  const seenBiomes = new Set<string>();
  for (let i = 0; i < ISLAND_SPAWN_POINTS.length; i++) {
    const r = (i + 0.37) / ISLAND_SPAWN_POINTS.length;
    let call = 0;
    const spawn = pickRandomIslandSpawn(() => (call++ === 0 ? r : 0.5));
    seenIds.add(spawn.id);
    seenBiomes.add(spawn.biome);
    assert.equal(spawn.y >= 0.5, true, `spawn ${spawn.id} should be well above ocean (${spawn.y})`);
    assert.equal(Math.hypot(spawn.x, spawn.z) < 75, true);
  }
  assert.equal(seenIds.size, ISLAND_SPAWN_POINTS.length);
  assert.equal(seenBiomes.size >= 4, true);
});




