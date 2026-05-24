export type EquipmentSlot = 'Weapon' | 'ChestArmor' | 'LegArmor' | 'Necklace' | 'Ring';
export type EquipSlotKey = 'Weapon' | 'ChestArmor' | 'LegArmor' | 'Necklace' | 'Ring1' | 'Ring2';
export type Grade = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS';
export type AreaType = 'QuietPassage' | 'MonsterDen' | 'GoldenVein' | 'HealingSpring' | 'EliteHunting' | 'MysticLibrary' | 'CursedSwamp' | 'AncientRuins';
export type MonsterStyle = 'TUF' | 'POW' | 'AGI' | 'BAL';

export interface EquipmentItem {
  id: string;
  slot: EquipmentSlot;
  grade: Grade;
  dropFloor: number;
  refineLevel: number;
  prefixId: string | null;
  baseAtk: number;
  baseDef: number;
  baseHp?: number;
  itemName?: string;
  isLocked?: boolean;
  prefixBoostLevel?: number; // 0-3: each +10% to all prefix values
}

export interface PrefixEffect {
  type: string;
  value?: number;
  value2?: number;
  maxPct?: number;
  chance?: number;
  duration?: number;
  amount?: number;
  effects?: PrefixEffect[];
}

export interface PrefixDef {
  id: string;
  name: string;
  grade: Grade;
  targetSlots: EquipmentSlot[];  // Ring (not Ring1/Ring2)
  effect: PrefixEffect;
  weight: number;
}

export interface ArtifactDef {
  id: number;
  name: string;
  grade: Grade;
  description: string;
}

export interface OwnedArtifact {
  id: number;
  stacks: number; // 1 〜 MAX_ARTIFACT_STACKS
}

export interface MonsterDef {
  name: string;
  style: MonsterStyle;
}

export interface AreaEquipDef {
  areaId: number;
  weapon: { nameA: string; nameB: string; baseAtk: number };
  chest:  { nameA: string; nameB: string; baseDef: number };
  legs:   { nameA: string; nameB: string; baseDef: number };
  neck:   { nameA: string; nameB: string; baseHp: number };
  ring:   { nameA: string; nameB: string; baseHp: number };
}

export interface AreaDef {
  id: number;
  name: string;
  theme: string;
  floorMin: number;
  floorMax: number;
  monsters: MonsterDef[];
  bossName: string;
  recommendedPower: number;
}

export interface PlayerStats {
  currentHp: number;
  baseHp: number;
  baseAtk: number;
  baseDef: number;
  baseSpeed: number;
}

export interface EquippedGear {
  Weapon: EquipmentItem | null;
  ChestArmor: EquipmentItem | null;
  LegArmor: EquipmentItem | null;
  Necklace: EquipmentItem | null;
  Ring1: EquipmentItem | null;
  Ring2: EquipmentItem | null;
}

export interface PermanentUpgrades {
  strengthLevel: number;
  fortitudeLevel: number;
  explorationBootsLevel: number;
  critLevel: number;          // max 20: +0.5% crit rate/lv
  luckLevel: number;          // max 20: +1% high-rare bonus/lv
  alchemyLevel: number;       // max 10: -3% refine cost/lv
  magicAffinityLevel: number; // max 10: +5% magic stone drop chance/lv
}

export interface CombatLogEntry {
  id?: string;
  turn: number;
  actor: 'player' | 'enemy';
  text: string;
  damage?: number;
  heal?: number;
  isCrit?: boolean;
}

export interface CombatState {
  enemyName: string;
  enemyFloor: number;
  enemyStyle?: MonsterStyle;
  isBoss: boolean;
  enemyHpMax: number;
  enemyHpCurrent: number;
  playerHpCurrent: number;
  turn: number;
  playerGauge: number;
  enemyGauge: number;
  combatLog: CombatLogEntry[];
  phoenixTriggered: boolean;
  thunderSlowTurnsLeft: number;
  isFinished: boolean;
  playerWon: boolean;
}

export interface LogEntry {
  id: string;
  type: 'step' | 'encounter' | 'treasure' | 'spring' | 'floor' | 'combat' | 'system' | 'boss';
  text: string;
}

export type ExpeditionOutcome = 'clear' | 'defeated' | 'retreat' | null;

export interface ExpeditionState {
  areaId: number;
  currentFloor: number;
  areaType: AreaType;
  log: LogEntry[];
  combat: CombatState | null;
  isActive: boolean;
  stepIntervalMs: number;
  goldEarned: number;
  stonesEarned: number;
  enemiesDefeated: number;
  itemsFound: EquipmentItem[];
  outcome: ExpeditionOutcome;
  autoSoldCount?: number;
}

export interface ComputedStats {
  maxHp: number;
  atk: number;
  def: number;
  speed: number;
  critRate: number;
  critDmgMult: number;
  lifestealPct: number;
  goldPct: number;
  defPenetrationPct: number;
  immortalHpPct: number;
  phoenixRevivalPct: number;
  hasPhoenix: boolean;
  evenTurnBonusDmg: number;
  bossAtkBonusPct: number;
  berserkMaxPct: number;
  thunderChance: number;
  chestDropPct: number;
  highRareDropBonus: number;
  dmgReductionPct: number;
}

export interface LifetimeStats {
  totalEnemiesDefeated: number;
  totalGoldEarned: number;
  totalGachaPulls: number;
  totalItemsFound: number;
  maxFloorReached: number;
  areasCleared: number;
  totalMagicStonesEarned: number;
}

export interface SpeedSettings {
  baseStepMs: number;
  minStepMs: number;
  combatMs: number;
}

export interface GameState {
  player: PlayerStats;
  equipped: EquippedGear;
  inventory: EquipmentItem[];
  gold: number;
  magicStones: number;
  magicDust: number;
  upgrades: PermanentUpgrades;
  unlockedAreaIds: number[];
  clearedBossFloors: number[];
  ownedArtifacts: OwnedArtifact[];
  equippedArtifactIds: number[];
  expedition: ExpeditionState | null;
  autoSellGrades: Grade[];
  autoDisassembleGrades: Grade[];
  lifetimeStats: LifetimeStats;
  claimedAchievementIds: string[];
  speedSettings: SpeedSettings;
  gachaPityCount: number;
  inventoryExpansionLevel: number;
  autoChain: boolean;
  autoRepeat: boolean;
  discoveredBossAreaIds: number[];
  discoveredMonsterNames: string[];
}
