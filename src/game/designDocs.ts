export interface GroundingCitation {
  title: string;
  uri: string;
}

export interface ServerBooking {
  id: string;
  playerName: string;
  serverId: string;
  serverName: string;
  platform: string;
  slotTime: string;
  squadSize: number;
  createdAt: string;
}

export const UE5_NETWORK_ARCHITECTURE_DOC = {
  title: 'Unreal Engine 5 Dedicated Server Network Architecture',
  subtitle: 'Authoritative Persistence, Iris Replication & Cross-Play Server Browser Protocol',
  sections: [
    {
      heading: '1. Authoritative Server Topology & Tick Pipeline',
      summary:
        'Each shard runs a headless Unreal Engine 5.4+ Linux Dedicated Server container orchestrated by Kubernetes/Agones at 60Hz (120Hz for Tournament Arenas). Clients never own world mutations; movement, ballistics, harvesting, and base building transmit RPCs validated server-side before state commit.',
      bullets: [
        'Primary NetDriver: UIpNetDriver backed by Iris Replication System for spatial grid cell partitioning (100m x 100m cells) and dynamic update frequency scaling.',
        'Anti-Cheat Validation Gate: UMovementValidationComponent enforces max horizontal velocity (12.5 m/s * 1.45 tolerance), terrain clearance ceiling (+14m without structure support), and action rate-limiters.',
        'PC Net Transport: High-performance Steam Datagram Relay (SDR) and P2P sockets optimized for ultra-low latency Steam PC multiplayer sessions.',
      ],
    },
    {
      heading: '2. Server-Side Persistence & Encrypted State WAL',
      summary:
        'Building pieces, Tool Cupboards, player inventories, and deployables persist across restarts and wipe schedules using a Write-Ahead Log (WAL) flushed asynchronously to encrypted storage.',
      bullets: [
        'UPersistentWorldSubsystem: Tracks dirty actors (ABuildingBlock, AContainerActor, AToolCupboard) via GUIDs and serializes delta snapshots every 250ms.',
        'Encryption-at-Rest: Serialized binary/JSON world chunks are sealed with AES-256-GCM authenticated encryption before hitting persistent disk volumes.',
        'Disaster Recovery: Automated daily/periodic encrypted snapshots stored in immutable backup buckets with point-in-time shard restore.',
      ],
    },
    {
      heading: '3. Real-Time Synchronization of World Objects',
      summary:
        'Dynamic structures (Twig -> Armored upgrades), resource node depletion/respawn timers, and combat projectiles synchronize with minimal bandwidth overhead.',
      bullets: [
        'FastArraySerializer (FFastArraySerializer): Delta-replicates large building arrays (10,000+ pieces) only for changed elements within the player network relevancy radius.',
        'Net Dormancy: Static base foundations enter DORM_DormantAll when undamaged, waking instantly to DORM_Awake on hammer upgrade or raid damage RPC.',
        'Client Prediction & Reconciliation: Local placement shows an optimistic blueprint mesh while awaiting Server_PlaceBuilding_Implementation confirmation.',
      ],
    },
    {
      heading: '4. Server Browser Communication Protocol',
      summary:
        'A dual-plane protocol separates global directory discovery from low-latency live shard telemetry.',
      bullets: [
        'Discovery Plane (HTTPS REST / JSON): Shards register heartbeats every 10s to the Master Directory (/api/servers) publishing Region, Mode, Map Seed, Wipe Schedule, TickRateHz, and CrossPlay bitmask.',
        'Ping & Query Plane (UDP A2S / WebSocket Probe): Clients measure RTT via lightweight echo frames before initiating full DTLS/WebSocket handshake.',
        'Live Sync Plane (WebSocket /ws): Room-isolated pub/sub delivers init state, delta building:created/updated events, proximity voice frames, and anti-cheat alerts.',
      ],
    },
  ],
};

export const SURVIVAL_MECHANICS_TDD = {
  title: 'Core Survival Mechanics — Technical Design Document',
  subtitle: 'Inventory Data Structures, Crafting Pipeline & Vital Attribute Simulation',
  dataStructures: `// 1. Player Inventory & Hotbar Data Structures (TS / UE5 C++ Equivalent)
struct FResourceBag {
  int32 Wood;   // Timber gathered from conifers
  int32 Stone;  // Chiseled rock from boulder nodes
  int32 Metal;  // Refined ore / barrel salvage
  int32 Scrap;  // Tech currency from monuments & barrels
  int32 Cloth;  // Fibers & animal hide
};

struct FInventorySlot {
  int32 SlotIndex;        // 0..5 Hotbar, 6..29 Main Backpack
  FName ItemId;           // "rock" | "hatchet" | "pickaxe" | "bow" | "rifle" | "building_plan" | "hammer"
  int32 StackCount;       // 1 for tools/weapons, up to 1000 for stackables
  float Durability;       // Current durability (0..MaxDurability)
  float MaxDurability;
};

// 2. Crafting Recipe Schema
struct FCraftingRecipe {
  FName RecipeId;
  FName ResultItemId;
  EItemCategory Category; // Tools | Weapons | Building | Medical
  TMap<FName, int32> Cost;
  float CraftDurationSec;
  int32 OutputQuantity;
};

// 3. Survival Attribute System
struct FSurvivalAttributes {
  float Health;      // [0..100], <= 0 triggers Downed/Respawn state
  float Hunger;      // [0..100], decays at -0.14/sec (-0.28/sec sprinting)
  float Thirst;      // [0..100], decays at -0.18/sec
  float Radiation;   // [0..100] near monuments
  float Comfort;     // [0..100] near active Campfire (+HP regen)
};`,
  attributeRules: [
    {
      attribute: 'Health (HP)',
      range: '0 – 100',
      decayFormula: '-1.5 HP/sec when Hunger == 0 or Thirst == 0; instant burst from Raider/Wolf/Fall damage.',
      recovery: '+35 HP instant via Field Bandage; +1.2 HP/sec passive when Comfort > 50% and Hunger/Thirst > 60%.',
    },
    {
      attribute: 'Hunger (Calories)',
      range: '0 – 100',
      decayFormula: '-0.14 units/sec baseline; +40% burn rate while sprinting or swinging heavy melee tools.',
      recovery: 'Cooked Meat / Rations restore +25 to +45 Hunger and +5 HP.',
    },
    {
      attribute: 'Thirst (Hydration)',
      range: '0 – 100',
      decayFormula: '-0.18 units/sec baseline; accelerates in desert/daylight peak.',
      recovery: 'Fresh Water / Cactus / Jugs restore +30 to +50 Thirst.',
    },
  ],
};
