import type { ResourceBag, ToolId } from './types';

export interface StoreItem {
  id: string;
  name: string;
  category: 'Weapons' | 'Tools' | 'Supply Drop' | 'Medical';
  priceScrap: number;
  description: string;
  grantItem?: {
    itemId: ToolId;
    name: string;
    amount: number;
    roleHint: string;
  };
  grantResources?: Partial<ResourceBag>;
  vitalBoost?: {
    hp?: number;
    hunger?: number;
    thirst?: number;
  };
}

export const STORE_ITEMS: StoreItem[] = [
  {
    id: 'store_salvaged_ar',
    name: 'Salvaged AR Tactical Kit',
    category: 'Weapons',
    priceScrap: 75,
    description: 'High-DPS automatic rifle with +20 Metal Fragments for raiding and defense.',
    grantItem: {
      itemId: 'rifle',
      name: 'Salvaged AR',
      amount: 1,
      roleHint: 'High-DPS Auto',
    },
    grantResources: { metal: 20 },
  },
  {
    id: 'store_hunting_bow',
    name: 'Bandit Compound Bow',
    category: 'Weapons',
    priceScrap: 30,
    description: 'Silent ranged hunting bow ready for monument patrol takedowns.',
    grantItem: {
      itemId: 'bow',
      name: 'Hunting Bow',
      amount: 1,
      roleHint: 'Silent Ranged',
    },
  },
  {
    id: 'store_pickaxe_pro',
    name: 'Outpost Salvaged Pickaxe',
    category: 'Tools',
    priceScrap: 25,
    description: '2.5x ore and stone harvesting efficiency across island ridges.',
    grantItem: {
      itemId: 'pickaxe',
      name: 'Stone Pickaxe',
      amount: 1,
      roleHint: '2.5x Ore & Stone',
    },
  },
  {
    id: 'store_supply_drop',
    name: 'Bandit Supply Airdrop',
    category: 'Supply Drop',
    priceScrap: 45,
    description: 'Instant crate drop: +220 Wood, +160 Stone, +60 Metal, +30 Cloth.',
    grantResources: { wood: 220, stone: 160, metal: 60, cloth: 30 },
  },
  {
    id: 'store_medkit_pack',
    name: 'Combat Medkit & Ration',
    category: 'Medical',
    priceScrap: 20,
    description: 'Equips 3x Field Bandages and immediately restores +40 HP, +35 Hunger, +35 Thirst.',
    grantItem: {
      itemId: 'bandage',
      name: 'Field Bandage',
      amount: 3,
      roleHint: '+35 HP Heal',
    },
    vitalBoost: { hp: 40, hunger: 35, thirst: 35 },
  },
  {
    id: 'store_campfire_kit',
    name: 'Night Survivor Camp Kit',
    category: 'Tools',
    priceScrap: 15,
    description: 'Equips 2x Campfire Kits plus +80 Wood for night warmth and HP regen.',
    grantItem: {
      itemId: 'campfire',
      name: 'Campfire Kit',
      amount: 2,
      roleHint: 'Night Warmth',
    },
    grantResources: { wood: 80 },
  },
];

// Authentic Rust Bandit Camp Big Wheel (25 sectors)
export type WheelMultiplier = 1 | 3 | 5 | 10 | 20;

export const WHEEL_SECTORS: WheelMultiplier[] = [
  1, 3, 1, 5, 1,
  3, 1, 10, 1, 3,
  1, 5, 1, 3, 20,
  1, 3, 1, 5, 1,
  3, 1, 10, 1, 5,
];

export const WHEEL_COLORS: Record<WheelMultiplier, string> = {
  1: '#b89448',
  3: '#4a8db7',
  5: '#6b8e4e',
  10: '#cd412b',
  20: '#d98a2b',
};

export function stepWheelPhysics(
  angleRad: number,
  angularVelRad: number,
  dtSec: number
): { angle: number; velocity: number; stopped: boolean } {
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  const nextAngle = angleRad + angularVelRad * clampedDt;

  // Viscous drag + peg friction spike as velocity drops
  const sectorStep = (Math.PI * 2) / WHEEL_SECTORS.length;
  const mod = ((nextAngle % sectorStep) + sectorStep) % sectorStep;
  const nearPeg = mod < 0.06 || mod > sectorStep - 0.06;
  const pegDrag = nearPeg ? 0.55 : 0;
  const decel = (1.15 + angularVelRad * 0.28 + pegDrag) * clampedDt;
  const nextVel = Math.max(0, angularVelRad - decel);

  return {
    angle: nextAngle,
    velocity: nextVel,
    stopped: nextVel <= 0.04,
  };
}

export function resolveWheelSector(angleRad: number): {
  sectorIndex: number;
  multiplier: WheelMultiplier;
} {
  const twoPi = Math.PI * 2;
  // Pointer sits at top (-PI/2); wheel rotates clockwise as angle increases
  const normalized = (((-angleRad % twoPi) + twoPi) % twoPi);
  const sectorSize = twoPi / WHEEL_SECTORS.length;
  const sectorIndex = Math.floor(normalized / sectorSize) % WHEEL_SECTORS.length;
  return {
    sectorIndex,
    multiplier: WHEEL_SECTORS[sectorIndex],
  };
}

export function calculateWheelPayout(
  bets: Partial<Record<WheelMultiplier, number>>,
  landedMultiplier: WheelMultiplier
): { totalWagered: number; totalReturn: number; netProfit: number } {
  let totalWagered = 0;
  let totalReturn = 0;
  for (const [key, amount] of Object.entries(bets)) {
    const mult = Number(key) as WheelMultiplier;
    const wager = Math.max(0, Math.floor(amount ?? 0));
    totalWagered += wager;
    if (mult === landedMultiplier && wager > 0) {
      totalReturn += wager * (mult + 1);
    }
  }
  return {
    totalWagered,
    totalReturn,
    netProfit: totalReturn - totalWagered,
  };
}

// Scrap Blackjack 21 helpers
export interface PlayingCard {
  rank: string;
  suit: '♠' | '♥' | '♦' | '♣';
  value: number;
}

export function createShuffledDeck(rng: () => number = Math.random): PlayingCard[] {
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const suits: PlayingCard['suit'][] = ['♠', '♥', '♦', '♣'];
  const deck: PlayingCard[] = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      const value =
        rank === 'A' ? 11 : ['K', 'Q', 'J'].includes(rank) ? 10 : Number(rank);
      deck.push({ rank, suit, value });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function scoreBlackjackHand(hand: PlayingCard[]): number {
  let total = 0;
  let aces = 0;
  for (const card of hand) {
    total += card.value;
    if (card.rank === 'A') aces += 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

export function canBuyStoreItem(scrapBalance: number, item: StoreItem): boolean {
  return scrapBalance >= item.priceScrap;
}
