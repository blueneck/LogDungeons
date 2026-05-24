export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  stoneReward: number;
  check: (stats: AchievementStats) => boolean;
  getProgress?: (stats: AchievementStats) => { current: number; target: number };
}

export interface AchievementStats {
  totalEnemiesDefeated: number;
  totalGoldEarned: number;
  totalGachaPulls: number;
  totalItemsFound: number;
  maxFloorReached: number;
  areasCleared: number;
  combatPower: number;
  totalMagicStonesEarned: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  // 討伐
  { id: 'kill_10',    title: '初討伐',       description: '敵を10体倒す',       stoneReward: 6,   check: s => s.totalEnemiesDefeated >= 10,    getProgress: s => ({ current: s.totalEnemiesDefeated,  target: 10 }) },
  { id: 'kill_50',    title: '戦士',         description: '敵を50体倒す',       stoneReward: 10,  check: s => s.totalEnemiesDefeated >= 50,    getProgress: s => ({ current: s.totalEnemiesDefeated,  target: 50 }) },
  { id: 'kill_100',   title: '百戦練磨',     description: '敵を100体倒す',      stoneReward: 20,  check: s => s.totalEnemiesDefeated >= 100,   getProgress: s => ({ current: s.totalEnemiesDefeated,  target: 100 }) },
  { id: 'kill_500',   title: '大量虐殺',     description: '敵を500体倒す',      stoneReward: 40,  check: s => s.totalEnemiesDefeated >= 500,   getProgress: s => ({ current: s.totalEnemiesDefeated,  target: 500 }) },
  { id: 'kill_1000',  title: '千の屍',       description: '敵を1000体倒す',     stoneReward: 100, check: s => s.totalEnemiesDefeated >= 1000,  getProgress: s => ({ current: s.totalEnemiesDefeated,  target: 1000 }) },

  // 探索
  { id: 'floor_5',    title: '初踏破',       description: '5階に到達する',       stoneReward: 6,   check: s => s.maxFloorReached >= 5,    getProgress: s => ({ current: s.maxFloorReached,  target: 5 }) },
  { id: 'floor_20',   title: '深層探索者',   description: '20階に到達する',      stoneReward: 10,  check: s => s.maxFloorReached >= 20,   getProgress: s => ({ current: s.maxFloorReached,  target: 20 }) },
  { id: 'floor_50',   title: '迷宮踏破者',   description: '50階に到達する',      stoneReward: 30,  check: s => s.maxFloorReached >= 50,   getProgress: s => ({ current: s.maxFloorReached,  target: 50 }) },
  { id: 'floor_100',  title: '深淵の探求者', description: '100階に到達する',     stoneReward: 60,  check: s => s.maxFloorReached >= 100,  getProgress: s => ({ current: s.maxFloorReached,  target: 100 }) },
  { id: 'area_3',     title: 'エリア制覇',   description: 'エリアを3つクリアする', stoneReward: 20, check: s => s.areasCleared >= 3,   getProgress: s => ({ current: s.areasCleared,  target: 3 }) },
  { id: 'area_10',    title: 'ダンジョンマスター', description: 'エリアを10つクリアする', stoneReward: 60, check: s => s.areasCleared >= 10,  getProgress: s => ({ current: s.areasCleared,  target: 10 }) },

  // Gold
  { id: 'gold_1k',    title: '小金持ち',     description: '累計1,000G稼ぐ',     stoneReward: 6,   check: s => s.totalGoldEarned >= 1000,    getProgress: s => ({ current: s.totalGoldEarned,  target: 1000 }) },
  { id: 'gold_10k',   title: '商人',         description: '累計10,000G稼ぐ',    stoneReward: 10,  check: s => s.totalGoldEarned >= 10000,   getProgress: s => ({ current: s.totalGoldEarned,  target: 10000 }) },
  { id: 'gold_100k',  title: '大富豪',       description: '累計100,000G稼ぐ',   stoneReward: 30,  check: s => s.totalGoldEarned >= 100000,  getProgress: s => ({ current: s.totalGoldEarned,  target: 100000 }) },

  // ガチャ
  { id: 'gacha_10',   title: 'ガチャ初心者', description: 'ガチャを10回引く',    stoneReward: 6,   check: s => s.totalGachaPulls >= 10,   getProgress: s => ({ current: s.totalGachaPulls,  target: 10 }) },
  { id: 'gacha_50',   title: 'ガチャ中毒',   description: 'ガチャを50回引く',    stoneReward: 20,  check: s => s.totalGachaPulls >= 50,   getProgress: s => ({ current: s.totalGachaPulls,  target: 50 }) },
  { id: 'gacha_100',  title: 'ガチャ廃人',   description: 'ガチャを100回引く',   stoneReward: 40,  check: s => s.totalGachaPulls >= 100,  getProgress: s => ({ current: s.totalGachaPulls,  target: 100 }) },

  // アイテム
  { id: 'item_20',    title: 'コレクター',   description: 'アイテムを20個入手する', stoneReward: 10, check: s => s.totalItemsFound >= 20,   getProgress: s => ({ current: s.totalItemsFound,  target: 20 }) },
  { id: 'item_100',   title: '装備マニア',   description: 'アイテムを100個入手する', stoneReward: 30, check: s => s.totalItemsFound >= 100,  getProgress: s => ({ current: s.totalItemsFound,  target: 100 }) },

  // 戦闘力
  { id: 'power_1000',   title: '駆け出し',   description: '戦闘力1,000に達する',   stoneReward: 10,  check: s => s.combatPower >= 1000,    getProgress: s => ({ current: s.combatPower,  target: 1000 }) },
  { id: 'power_10000',  title: '強者',       description: '戦闘力10,000に達する',  stoneReward: 30,  check: s => s.combatPower >= 10000,   getProgress: s => ({ current: s.combatPower,  target: 10000 }) },
  { id: 'power_100000', title: '無双',       description: '戦闘力100,000に達する', stoneReward: 60,  check: s => s.combatPower >= 100000,  getProgress: s => ({ current: s.combatPower,  target: 100000 }) },

  // 宝石
  { id: 'stone_50',   title: '宝石集め',     description: '宝石を累計50個獲得',   stoneReward: 10,  check: s => s.totalMagicStonesEarned >= 50,   getProgress: s => ({ current: s.totalMagicStonesEarned,  target: 50 }) },
  { id: 'stone_300',  title: '宝石長者',     description: '宝石を累計300個獲得',  stoneReward: 40,  check: s => s.totalMagicStonesEarned >= 300,  getProgress: s => ({ current: s.totalMagicStonesEarned,  target: 300 }) },
];
