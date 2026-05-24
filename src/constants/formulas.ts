import { Grade, MonsterStyle, ComputedStats } from '../types';

export const STYLE_MULTIPLIERS: Record<MonsterStyle, { hp: number; atk: number; def: number; spd: number }> = {
  TUF: { hp: 1.30, atk: 0.80, def: 1.20, spd: 0.85 },
  POW: { hp: 0.80, atk: 1.30, def: 0.80, spd: 1.00 },
  AGI: { hp: 0.85, atk: 1.00, def: 0.90, spd: 1.40 },
  BAL: { hp: 1.00, atk: 1.00, def: 1.00, spd: 1.00 },
};

export const RARITY_MULTIPLIERS: Record<Grade, number> = {
  E: 0.8, D: 1.0, C: 1.2, B: 1.5, A: 2.0, S: 3.0, SS: 4.5, SSS: 6.0,
};

export const GRADE_INDEX: Record<Grade, number> = {
  E: 1, D: 2, C: 3, B: 4, A: 5, S: 6, SS: 7, SSS: 8,
};

export const GRADES: Grade[] = ['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];

export function calcDropAtk(floor: number, grade: Grade): number {
  return Math.round((10 + 1.8 * floor + 0.1 * Math.pow(floor, 1.4)) * RARITY_MULTIPLIERS[grade]);
}

export function calcDropDef(floor: number, grade: Grade): number {
  return Math.round((5 + 0.9 * floor + 0.05 * Math.pow(floor, 1.4)) * RARITY_MULTIPLIERS[grade]);
}

// 序盤フロアの難易度緩和: floor 1で65%、floor 20で100%に線形補間
function earlyFloorMult(floor: number): number {
  if (floor >= 20) return 1.0;
  return 0.65 + 0.35 * (floor - 1) / 19;
}

export function calcEnemyHp(floor: number): number {
  return Math.round((50 + 15 * floor + 0.05 * floor * floor) * earlyFloorMult(floor));
}

export function calcEnemyAtk(floor: number): number {
  return Math.round((5 + 4.0 * floor + 0.02 * Math.pow(floor, 1.5)) * earlyFloorMult(floor));
}

export function calcEnemyDef(floor: number): number {
  return Math.round(5 + 1.8 * floor + 0.12 * Math.pow(floor, 1.5));
}

export function calcEnemySpd(floor: number): number {
  return Math.round(10 + 0.1 * floor + 0.001 * floor * floor);
}

export function calcEnemyGold(floor: number): number {
  return Math.round(8 + 3 * floor + 0.1 * Math.pow(floor, 1.3));
}

export function calcBossHpMult(floor: number): number {
  return 1.2 + 0.0003 * floor * floor;
}

export function calcBossAtkDefMult(floor: number): number {
  return 1.2 + 0.00005 * floor * floor;
}

export function calcK(floor: number): number {
  return 150 + 25 * floor;
}

export function calcDamage(atk: number, def: number, floor: number, penetrationPct = 0): number {
  const k = calcK(floor);
  const effectiveDef = def * (1 - penetrationPct);
  return Math.max(1, Math.round(atk * k / (k + effectiveDef)));
}

export function calcRefineMultiplier(refLevel: number): number {
  return 1.0 + 0.1 * refLevel;
}

export function calcRefineCost(currentLevel: number): number {
  return Math.round(80 * Math.pow(currentLevel + 1, 1.5));
}

export function calcUpgradeCost(level: number): number {
  return Math.round(100 * Math.pow(1.12, level) + 50 * Math.pow(level, 1.3));
}

export function calcSellPrice(dropFloor: number, grade: Grade, refineLevel: number, hasPrefix: boolean): number {
  const prefixMult = hasPrefix ? 1.3 : 1.0;
  return Math.round((15 + 1.2 * dropFloor) * RARITY_MULTIPLIERS[grade] * (1 + 0.15 * refineLevel) * prefixMult);
}

export function calcRerollCost(grade: Grade): number {
  return 15 * GRADE_INDEX[grade];
}

export function calcCombatPower(stats: ComputedStats): number {
  return Math.round(stats.atk * 10 + stats.def * 8 + stats.maxHp * 0.15 + stats.speed * 5);
}

export const DISASSEMBLE_DUST: Record<Grade, number> = {
  E: 1, D: 3, C: 8, B: 15, A: 40, S: 120, SS: 350, SSS: 1000,
};

export const DISASSEMBLE_STONES: Record<Grade, { amount: number; chance: number }> = {
  E: { amount: 0, chance: 0 },
  D: { amount: 0, chance: 0 },
  C: { amount: 0, chance: 0 },
  B: { amount: 0, chance: 0 },
  A: { amount: 1, chance: 0.05 },
  S: { amount: 1, chance: 0.15 },
  SS: { amount: 3, chance: 1.0 },
  SSS: { amount: 10, chance: 1.0 },
};

export const MAX_ARTIFACT_STACKS = 5;
export const ARTIFACT_SLOT_COUNT = 8;

export function calcArtifactStackMult(stacks: number): number {
  return 1.0 + (stacks - 1) * 0.5; // 1x / 1.5x / 2x / 2.5x / 3x
}

export const BASE_STEP_INTERVAL_MS = 1500;
export const MIN_STEP_INTERVAL_MS = 700;
export const COMBAT_TURN_INTERVAL_MS = 900;
export const MAX_INVENTORY = 50;

export const INVENTORY_EXPANSION_MAX = 5;
export const INVENTORY_EXPANSION_SLOTS = 10;
export function calcInventoryExpansionCost(level: number): number {
  return Math.round(5000 * Math.pow(2.5, level));
}
export function calcMaxInventory(expansionLevel: number, hasArtifact4: boolean): number {
  return MAX_INVENTORY + (hasArtifact4 ? 5 : 0) + expansionLevel * INVENTORY_EXPANSION_SLOTS;
}

export const PREFIX_BOOST_MAX = 3;
export const PREFIX_BOOST_DUST_COST: Record<string, readonly [number, number, number]> = {
  E:   [10,   25,    50],
  D:   [30,   65,   130],
  C:   [80,  170,   350],
  B:  [200,  420,   850],
  A:  [500, 1050,  2100],
  S:  [1500, 3100,  6200],
  SS: [4000, 8200, 16500],
  SSS:[10000,20500, 41000],
};
