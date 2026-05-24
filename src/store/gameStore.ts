import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GameState, OwnedArtifact, EquipmentItem, EquipmentSlot, EquipSlotKey, Grade, SpeedSettings } from '../types';
import { computeStats } from '../engine/stats';
import {
  startExpedition, generateEquipment, addLogEntry, processCombatResult,
  processTreasure, endExpedition, rollEventType, calcStepIntervalMs, getItemSellPricePct,
  AREA_TYPE_LABELS,
} from '../engine/exploration';
import { createCombatState, runCombatTick } from '../engine/combat';
import {
  calcUpgradeCost, calcRefineCost, calcSellPrice, calcRerollCost,
  DISASSEMBLE_DUST, DISASSEMBLE_STONES,
  MAX_ARTIFACT_STACKS, ARTIFACT_SLOT_COUNT, calcArtifactStackMult,
  calcMaxInventory, INVENTORY_EXPANSION_MAX, calcInventoryExpansionCost,
  PREFIX_BOOST_DUST_COST, PREFIX_BOOST_MAX,
} from '../constants/formulas';
import { PREFIX_DATA, AREAS, ARTIFACT_DATA } from '../constants/masterdata';
import { calcBestEquipped } from '../utils/bestLoadout';
const uuidv4 = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

const SAVE_KEY = '@log_dungeons/gamestate';

const initialState: GameState = {
  player: {
    currentHp: 150,
    baseHp: 150,
    baseAtk: 10,
    baseDef: 5,
    baseSpeed: 10.0,
  },
  equipped: {
    Weapon: null, ChestArmor: null, LegArmor: null,
    Necklace: null, Ring1: null, Ring2: null,
  },
  inventory: [],
  gold: 200,
  magicStones: 5,
  magicDust: 0,
  upgrades: {
    strengthLevel: 0,
    fortitudeLevel: 0,
    explorationBootsLevel: 0,
    critLevel: 0,
    luckLevel: 0,
    alchemyLevel: 0,
    magicAffinityLevel: 0,
  },
  unlockedAreaIds: [1],
  clearedBossFloors: [],
  ownedArtifacts: [],
  equippedArtifactIds: [],
  expedition: null,
  autoSellGrades: [],
  autoDisassembleGrades: [],
  lifetimeStats: {
    totalEnemiesDefeated: 0,
    totalGoldEarned: 0,
    totalGachaPulls: 0,
    totalItemsFound: 0,
    maxFloorReached: 0,
    areasCleared: 0,
    totalMagicStonesEarned: 0,
  },
  claimedAchievementIds: [],
  gachaPityCount: 0,
  inventoryExpansionLevel: 0,
  autoChain: false,
  autoRepeat: false,
  speedSettings: {
    baseStepMs: 1500,
    minStepMs: 700,
    combatMs: 900,
  },
  discoveredBossAreaIds: [],
  discoveredMonsterNames: [],
};

interface GameActions {
  loadGame: () => Promise<void>;
  saveGame: () => Promise<void>;
  resetGame: () => void;

  // Expedition
  beginExpedition: (areaId: number) => void;
  retreatExpedition: () => void;
  tickStep: () => void;

  // Equipment
  equipItem: (item: EquipmentItem) => void;
  unequipSlot: (slot: EquipSlotKey) => void;
  sellItem: (itemId: string) => void;
  bulkSellItems: (itemIds: string[]) => void;
  disassembleItem: (itemId: string) => void;
  bulkDisassembleItems: (itemIds: string[]) => void;
  refineItem: (itemId: string) => void;
  rerollPrefix: (itemId: string) => void;

  // Upgrades
  upgradeStrength: () => void;
  upgradeFortitude: () => void;
  upgradeBoots: () => void;
  upgradeCrit: () => void;
  upgradeLuck: () => void;
  upgradeAlchemy: () => void;
  upgradeMagicAffinity: () => void;
  buyInventoryExpansion: () => void;

  // Artifacts
  equipArtifact: (id: number) => void;
  unequipArtifact: (id: number) => void;

  // Gacha
  pullEquipmentGacha: (count: 1 | 10, slot: EquipmentSlot) => EquipmentItem[];
  pullArtifactGacha: (count: 1 | 10) => number[];

  // Equipment extras
  lockItem: (itemId: string) => void;
  boostPrefix: (itemId: string) => void;
  autoEquipBest: () => void;

  // Settings
  setAutoSellGrades: (grades: Grade[]) => void;
  setAutoDisassembleGrades: (grades: Grade[]) => void;
  setSpeedSettings: (s: SpeedSettings) => void;
  toggleAutoChain: () => void;
  toggleAutoRepeat: () => void;

  // Achievements
  claimAchievement: (id: string) => void;
}

type GameStore = GameState & GameActions;

export const useGameStore = create<GameStore>((set, get) => ({
  ...initialState,

  loadGame: async () => {
    try {
      const saved = await AsyncStorage.getItem(SAVE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<GameState> & { ownedArtifactIds?: number[] };
        let merged = { ...initialState, ...parsed };
        // 旧フォーマット (ownedArtifactIds) → 新フォーマットへ移行
        if (parsed.ownedArtifactIds && !parsed.ownedArtifacts) {
          merged.ownedArtifacts = parsed.ownedArtifactIds.map(id => ({ id, stacks: 1 }));
          merged.equippedArtifactIds = parsed.ownedArtifactIds.slice(0, ARTIFACT_SLOT_COUNT);
        }
        set(merged);
      }
    } catch (e) {
      console.warn('Load failed', e);
    }
  },

  saveGame: async () => {
    try {
      const state = get();
      const toSave: GameState = {
        player: state.player,
        equipped: state.equipped,
        inventory: state.inventory,
        gold: state.gold,
        magicStones: state.magicStones,
        magicDust: state.magicDust,
        upgrades: state.upgrades,
        unlockedAreaIds: state.unlockedAreaIds,
        clearedBossFloors: state.clearedBossFloors,
        ownedArtifacts: state.ownedArtifacts,
        equippedArtifactIds: state.equippedArtifactIds,
        expedition: state.expedition,
        autoSellGrades: state.autoSellGrades,
        autoDisassembleGrades: state.autoDisassembleGrades,
        lifetimeStats: state.lifetimeStats,
        claimedAchievementIds: state.claimedAchievementIds,
        speedSettings: state.speedSettings,
        gachaPityCount: state.gachaPityCount,
        inventoryExpansionLevel: state.inventoryExpansionLevel,
        autoChain: state.autoChain,
        autoRepeat: state.autoRepeat,
        discoveredBossAreaIds: state.discoveredBossAreaIds,
        discoveredMonsterNames: state.discoveredMonsterNames,
      };
      await AsyncStorage.setItem(SAVE_KEY, JSON.stringify(toSave));
    } catch (e) {
      console.warn('Save failed', e);
    }
  },

  resetGame: () => set({ ...initialState }),

  beginExpedition: (areaId) => {
    const state = get();
    if (state.expedition?.isActive) return;
    const stats = computeStats(state);
    const next = startExpedition(state, areaId, stats);
    set(next);
  },

  retreatExpedition: () => {
    const state = get();
    if (!state.expedition) return;
    const exp = state.expedition;
    const stats = computeStats(state);
    const updatedExp = addLogEntry(
      { ...exp, combat: null, isActive: false, outcome: 'retreat' as const },
      { type: 'system', text: '── 撤退した。街へ帰還する。' }
    );
    set({
      expedition: updatedExp,
      player: { ...state.player, currentHp: stats.maxHp },
    });
    get().saveGame();
  },

  tickStep: () => {
    const state = get();
    const exp = state.expedition;
    if (!exp || !exp.isActive) return;

    const stats = computeStats(state);

    // 戦闘中のチック
    if (exp.combat && !exp.combat.isFinished) {
      const updatedCombat = runCombatTick(exp.combat, stats);
      const updatedExp = { ...exp, combat: updatedCombat };

      if (updatedCombat.isFinished) {
        const nextState = processCombatResult({ ...state, expedition: updatedExp }, stats);
        // 累計スタッツ更新
        let finalState = nextState;
        if (updatedCombat.playerWon) {
          const ls = nextState.lifetimeStats ?? state.lifetimeStats;
          const goldDiff = nextState.gold - state.gold;
          const floorReached = (updatedExp.areaId - 1) * 5 + updatedExp.currentFloor;
          const areasCleared = nextState.clearedBossFloors.length;
          finalState = {
            ...nextState,
            lifetimeStats: {
              ...ls,
              totalEnemiesDefeated: ls.totalEnemiesDefeated + 1,
              totalGoldEarned: ls.totalGoldEarned + Math.max(0, goldDiff),
              maxFloorReached: Math.max(ls.maxFloorReached, floorReached),
              areasCleared: Math.max(ls.areasCleared, areasCleared),
            },
          };
        }
        // 自動連鎖: エリアクリア後に次エリアへ自動開始
        if (state.autoChain && finalState.expedition?.outcome === 'clear') {
          const nextAreaId = (finalState.expedition?.areaId ?? 0) + 1;
          if (finalState.unlockedAreaIds.includes(nextAreaId)) {
            const chainStats = computeStats(finalState);
            const chainState = startExpedition(finalState, nextAreaId, chainStats);
            set(chainState);
            get().saveGame();
            return;
          }
        }
        set(finalState);
        // 通常敵撃破はセーブしない（JSON.stringifyがJSスレッドをブロックするため）
        // ボス撃破・全滅時のみセーブ
        if (!updatedCombat.playerWon || updatedCombat.isBoss) {
          get().saveGame();
        }
        return;
      }

      set({ expedition: updatedExp });
      return;
    }

    // 通常探索ステップ
    const floor = exp.currentFloor;
    const isBossFloor = floor % 5 === 0;

    if (isBossFloor) {
      // ボス戦
      const combat = createCombatState(floor, true, exp.areaId, state.player.currentHp, stats);
      const newBossIds = state.discoveredBossAreaIds.includes(exp.areaId)
        ? state.discoveredBossAreaIds
        : [...state.discoveredBossAreaIds, exp.areaId];
      let updatedExp = addLogEntry(exp, {
        type: 'boss',
        text: `━━ BOSS戦 ━━  ${combat.enemyName}  HP:${combat.enemyHpMax.toLocaleString()}`,
      });
      updatedExp = { ...updatedExp, combat };
      set({ expedition: updatedExp, discoveredBossAreaIds: newBossIds });
      return;
    }

    const eventType = rollEventType(exp.areaType, stats.chestDropPct);

    if (eventType === 'move') {
      const nextFloor = floor + 1;
      const area = AREAS.find(a => a.id === exp.areaId);
      const maxFloor = area?.floorMax ?? floor;

      if (nextFloor > maxFloor) {
        // エリアクリア
        let updatedExp = addLogEntry(exp, { type: 'system', text: `── ${area?.name}の最深部に達した。探索完了。` });
        updatedExp = { ...updatedExp, isActive: false };
        set({ expedition: updatedExp });
        get().saveGame();
        return;
      }

      let newAreaType = exp.areaType;
      let stepInterval = exp.stepIntervalMs;
      if (nextFloor % 5 !== 0) {
        newAreaType = ['QuietPassage', 'MonsterDen', 'GoldenVein', 'HealingSpring'][Math.floor(Math.random() * 4)] as any;
        stepInterval = calcStepIntervalMs(state, stats, newAreaType);
      }
      const areaLabel = nextFloor % 5 !== 0 ? `  【${AREA_TYPE_LABELS[newAreaType]}】` : '';
      let updatedExp = addLogEntry(
        { ...exp, areaType: newAreaType, stepIntervalMs: stepInterval, currentFloor: nextFloor },
        { type: 'step', text: `── F${nextFloor} へ進んだ。${areaLabel}` }
      );

      set({ expedition: updatedExp });
      return;
    }

    if (eventType === 'enemy') {
      const combat = createCombatState(floor, false, exp.areaId, state.player.currentHp, stats);
      const newMonsterNames = state.discoveredMonsterNames.includes(combat.enemyName)
        ? state.discoveredMonsterNames
        : [...state.discoveredMonsterNames, combat.enemyName];
      let updatedExp = addLogEntry(exp, {
        type: 'encounter',
        text: `${combat.enemyName} が現れた！  HP:${combat.enemyHpMax.toLocaleString()}`,
      });
      updatedExp = { ...updatedExp, combat };
      set({ expedition: updatedExp, discoveredMonsterNames: newMonsterNames });
      return;
    }

    if (eventType === 'treasure') {
      const nextState = processTreasure(state, floor, exp.areaId, stats.highRareDropBonus);
      const itemAdded = nextState.inventory.length > state.inventory.length;
      const ls = nextState.lifetimeStats ?? state.lifetimeStats;
      set({
        ...nextState,
        lifetimeStats: {
          ...ls,
          totalItemsFound: ls.totalItemsFound + (itemAdded ? 1 : 0),
        },
      });
      get().saveGame();
      return;
    }

    if (eventType === 'spring') {
      const healAmt = Math.round(stats.maxHp * 0.50);
      const newHp = Math.min(stats.maxHp, state.player.currentHp + healAmt);
      const updatedExp = addLogEntry(exp, {
        type: 'spring',
        text: `癒やしの泉を発見！ HP +${healAmt.toLocaleString()} 回復した。`,
      });
      set({
        player: { ...state.player, currentHp: newHp },
        expedition: updatedExp,
      });
    }
  },

  equipItem: (item) => {
    const state = get();
    let targetSlot: EquipSlotKey = item.slot === 'Ring' ? 'Ring1' : item.slot;
    if (item.slot === 'Ring' && state.equipped.Ring1 !== null && state.equipped.Ring2 === null) {
      targetSlot = 'Ring2';
    }
    const currentEquipped = state.equipped[targetSlot];
    const newInventory = state.inventory
      .filter(i => i.id !== item.id)
      .concat(currentEquipped ? [currentEquipped] : []);
    set({
      equipped: { ...state.equipped, [targetSlot]: item },
      inventory: newInventory,
    });
    get().saveGame();
  },

  unequipSlot: (slot) => {
    const state = get();
    const item = state.equipped[slot];
    if (!item) return;
    set({
      equipped: { ...state.equipped, [slot]: null },
      inventory: [...state.inventory, item],
    });
    get().saveGame();
  },

  sellItem: (itemId) => {
    const state = get();
    const item = state.inventory.find(i => i.id === itemId);
    if (!item) return;
    const hasPrefix = item.prefixId !== null;
    let price = calcSellPrice(item.dropFloor, item.grade, item.refineLevel, hasPrefix);
    const artSt = (id: number): number => {
      if (!state.equippedArtifactIds.includes(id)) return 0;
      return state.ownedArtifacts.find(a => a.id === id)?.stacks ?? 0;
    };
    let sellMult = 1.0 + getItemSellPricePct(item.prefixId);
    const s12 = artSt(12); if (s12 > 0) sellMult += 0.05 * calcArtifactStackMult(s12);
    const s28 = artSt(28); if (s28 > 0) sellMult += 0.10 * calcArtifactStackMult(s28);
    const s68 = artSt(68); if (s68 > 0) sellMult += 0.15 * calcArtifactStackMult(s68);
    const s87 = artSt(87); if (s87 > 0) sellMult += 0.30 * calcArtifactStackMult(s87);
    price = Math.round(price * sellMult);
    set({
      gold: state.gold + price,
      inventory: state.inventory.filter(i => i.id !== itemId),
    });
    get().saveGame();
  },

  bulkSellItems: (itemIds) => {
    const state = get();
    const artSt = (id: number): number => {
      if (!state.equippedArtifactIds.includes(id)) return 0;
      return state.ownedArtifacts.find(a => a.id === id)?.stacks ?? 0;
    };
    let artifactSellBonus = 0;
    const sb12 = artSt(12); if (sb12 > 0) artifactSellBonus += 0.05 * calcArtifactStackMult(sb12);
    const sb28 = artSt(28); if (sb28 > 0) artifactSellBonus += 0.10 * calcArtifactStackMult(sb28);
    const sb68 = artSt(68); if (sb68 > 0) artifactSellBonus += 0.15 * calcArtifactStackMult(sb68);
    const sb87 = artSt(87); if (sb87 > 0) artifactSellBonus += 0.30 * calcArtifactStackMult(sb87);
    const idSet = new Set(itemIds);
    let totalGold = 0;
    for (const item of state.inventory) {
      if (!idSet.has(item.id) || item.isLocked) continue;
      const hasPrefix = item.prefixId !== null;
      const itemSellMult = 1.0 + getItemSellPricePct(item.prefixId) + artifactSellBonus;
      totalGold += Math.round(calcSellPrice(item.dropFloor, item.grade, item.refineLevel, hasPrefix) * itemSellMult);
    }
    set({
      gold: state.gold + totalGold,
      inventory: state.inventory.filter(i => !idSet.has(i.id) || i.isLocked),
    });
    get().saveGame();
  },

  disassembleItem: (itemId) => {
    const state = get();
    const item = state.inventory.find(i => i.id === itemId);
    if (!item) return;
    let dust = DISASSEMBLE_DUST[item.grade];
    const stoneInfo = DISASSEMBLE_STONES[item.grade];
    let stones = 0;

    if (stoneInfo.chance > 0) {
      if (stoneInfo.chance >= 1.0) {
        stones = stoneInfo.amount;
      } else if (Math.random() < stoneInfo.chance) {
        stones = stoneInfo.amount;
      }
    }

    // Artifact 25: E装備分解時20%で+1
    const art25St = state.equippedArtifactIds.includes(25)
      ? (state.ownedArtifacts.find(a => a.id === 25)?.stacks ?? 0) : 0;
    if (item.grade === 'E' && art25St > 0 && Math.random() < 0.20 * calcArtifactStackMult(art25St)) {
      dust += 1;
    }
    // Artifact 46: 5%で魔石追加
    const art46St = state.equippedArtifactIds.includes(46)
      ? (state.ownedArtifacts.find(a => a.id === 46)?.stacks ?? 0) : 0;
    if (art46St > 0 && Math.random() < 0.05 * calcArtifactStackMult(art46St)) {
      stones += 1;
    }

    set({
      magicDust: state.magicDust + dust,
      magicStones: state.magicStones + stones,
      inventory: state.inventory.filter(i => i.id !== itemId),
    });
    get().saveGame();
  },

  bulkDisassembleItems: (itemIds) => {
    const state = get();
    const idSet = new Set(itemIds);
    let totalDust = 0;
    let totalStones = 0;
    const art25StBulk = state.equippedArtifactIds.includes(25)
      ? (state.ownedArtifacts.find(a => a.id === 25)?.stacks ?? 0) : 0;
    const art46StBulk = state.equippedArtifactIds.includes(46)
      ? (state.ownedArtifacts.find(a => a.id === 46)?.stacks ?? 0) : 0;
    for (const item of state.inventory) {
      if (!idSet.has(item.id) || item.isLocked) continue;
      let dust = DISASSEMBLE_DUST[item.grade];
      const stoneInfo = DISASSEMBLE_STONES[item.grade];
      let stones = 0;
      if (stoneInfo.chance >= 1.0) {
        stones = stoneInfo.amount;
      } else if (stoneInfo.chance > 0 && Math.random() < stoneInfo.chance) {
        stones = stoneInfo.amount;
      }
      if (item.grade === 'E' && art25StBulk > 0 && Math.random() < 0.20 * calcArtifactStackMult(art25StBulk)) {
        dust += 1;
      }
      if (art46StBulk > 0 && Math.random() < 0.05 * calcArtifactStackMult(art46StBulk)) {
        stones += 1;
      }
      totalDust += dust;
      totalStones += stones;
    }
    set({
      magicDust: state.magicDust + totalDust,
      magicStones: state.magicStones + totalStones,
      inventory: state.inventory.filter(i => !idSet.has(i.id) || i.isLocked),
    });
    get().saveGame();
  },

  refineItem: (itemId) => {
    const state = get();
    const item = state.inventory.find(i => i.id === itemId);
    if (!item || item.refineLevel >= 10) return;
    let cost = calcRefineCost(item.refineLevel);
    const alchReduction = Math.max(0, 1 - 0.03 * (state.upgrades.alchemyLevel ?? 0));
    cost = Math.round(cost * alchReduction);
    const artSt = (id: number): number => {
      if (!state.equippedArtifactIds.includes(id)) return 0;
      return state.ownedArtifacts.find(a => a.id === id)?.stacks ?? 0;
    };
    const r2  = artSt(2);  if (r2  > 0) cost = Math.round(cost * (1 - 0.03 * calcArtifactStackMult(r2)));
    const r13 = artSt(13); if (r13 > 0) cost = Math.round(cost * (1 - 0.02 * calcArtifactStackMult(r13)));
    const r24 = artSt(24); if (r24 > 0) cost = Math.round(cost * (1 - 0.02 * calcArtifactStackMult(r24)));
    const r45 = artSt(45); if (r45 > 0) cost = Math.round(cost * (1 - 0.05 * calcArtifactStackMult(r45)));
    const r48 = artSt(48); if (r48 > 0) cost = Math.round(cost * (1 - 0.05 * calcArtifactStackMult(r48)));
    const r54 = artSt(54); if (r54 > 0) cost = Math.round(cost * (1 - 0.10 * calcArtifactStackMult(r54)));
    const r91 = artSt(91); if (r91 > 0) cost = Math.round(cost * (1 - 0.15 * calcArtifactStackMult(r91)));
    if (state.gold < cost) return;
    const newItem = { ...item, refineLevel: item.refineLevel + 1 };
    set({
      gold: state.gold - cost,
      inventory: state.inventory.map(i => i.id === itemId ? newItem : i),
    });
    get().saveGame();
  },

  rerollPrefix: (itemId) => {
    const state = get();
    const item = state.inventory.find(i => i.id === itemId);
    if (!item) return;
    let cost = calcRerollCost(item.grade);
    const artStRr = (id: number): number => {
      if (!state.equippedArtifactIds.includes(id)) return 0;
      return state.ownedArtifacts.find(a => a.id === id)?.stacks ?? 0;
    };
    const rr20 = artStRr(20); if (rr20 > 0) cost = Math.max(5, cost - Math.round(1 * calcArtifactStackMult(rr20)));
    const rr47 = artStRr(47); if (rr47 > 0) cost = Math.max(5, Math.round(cost * (1 - 0.05 * calcArtifactStackMult(rr47))));
    const rr70 = artStRr(70); if (rr70 > 0) cost = Math.round(cost * (1 - 0.10 * calcArtifactStackMult(rr70)));
    if (state.magicDust < cost) return;

    const candidates = PREFIX_DATA.filter(p => p.targetSlots.includes(item.slot));
    if (candidates.length === 0) return;
    const totalWeight = candidates.reduce((s, p) => s + p.weight, 0);
    let r = Math.random() * totalWeight;
    let newPrefixId: string | null = null;
    for (const p of candidates) {
      r -= p.weight;
      if (r <= 0) { newPrefixId = p.id; break; }
    }

    const newItem = { ...item, prefixId: newPrefixId };
    set({
      magicDust: state.magicDust - cost,
      inventory: state.inventory.map(i => i.id === itemId ? newItem : i),
    });
    get().saveGame();
  },

  upgradeStrength: () => {
    const state = get();
    const nextLv = state.upgrades.strengthLevel + 1;
    if (nextLv > 100) return;
    const cost = calcUpgradeCost(nextLv);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, upgrades: { ...state.upgrades, strengthLevel: nextLv } });
    get().saveGame();
  },

  upgradeFortitude: () => {
    const state = get();
    const nextLv = state.upgrades.fortitudeLevel + 1;
    if (nextLv > 100) return;
    const cost = calcUpgradeCost(nextLv);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, upgrades: { ...state.upgrades, fortitudeLevel: nextLv } });
    get().saveGame();
  },

  upgradeBoots: () => {
    const state = get();
    const nextLv = state.upgrades.explorationBootsLevel + 1;
    if (nextLv > 9) return;
    const cost = calcUpgradeCost(nextLv);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, upgrades: { ...state.upgrades, explorationBootsLevel: nextLv } });
    get().saveGame();
  },

  upgradeCrit: () => {
    const state = get();
    const nextLv = (state.upgrades.critLevel ?? 0) + 1;
    if (nextLv > 20) return;
    const cost = calcUpgradeCost(nextLv);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, upgrades: { ...state.upgrades, critLevel: nextLv } });
    get().saveGame();
  },

  upgradeLuck: () => {
    const state = get();
    const nextLv = (state.upgrades.luckLevel ?? 0) + 1;
    if (nextLv > 20) return;
    const cost = calcUpgradeCost(nextLv);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, upgrades: { ...state.upgrades, luckLevel: nextLv } });
    get().saveGame();
  },

  upgradeAlchemy: () => {
    const state = get();
    const nextLv = (state.upgrades.alchemyLevel ?? 0) + 1;
    if (nextLv > 10) return;
    const cost = calcUpgradeCost(nextLv);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, upgrades: { ...state.upgrades, alchemyLevel: nextLv } });
    get().saveGame();
  },

  upgradeMagicAffinity: () => {
    const state = get();
    const nextLv = (state.upgrades.magicAffinityLevel ?? 0) + 1;
    if (nextLv > 10) return;
    const cost = calcUpgradeCost(nextLv);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, upgrades: { ...state.upgrades, magicAffinityLevel: nextLv } });
    get().saveGame();
  },

  buyInventoryExpansion: () => {
    const state = get();
    if (state.inventoryExpansionLevel >= INVENTORY_EXPANSION_MAX) return;
    const cost = calcInventoryExpansionCost(state.inventoryExpansionLevel);
    if (state.gold < cost) return;
    set({ gold: state.gold - cost, inventoryExpansionLevel: state.inventoryExpansionLevel + 1 });
    get().saveGame();
  },

  lockItem: (itemId) => {
    const state = get();
    const item = state.inventory.find(i => i.id === itemId);
    if (!item) return;
    set({ inventory: state.inventory.map(i => i.id === itemId ? { ...i, isLocked: !i.isLocked } : i) });
    get().saveGame();
  },

  boostPrefix: (itemId) => {
    const state = get();
    const item = state.inventory.find(i => i.id === itemId);
    if (!item || !item.prefixId) return;
    const currentBoost = item.prefixBoostLevel ?? 0;
    if (currentBoost >= PREFIX_BOOST_MAX) return;
    const prefix = PREFIX_DATA.find(p => p.id === item.prefixId);
    if (!prefix) return;
    const cost = PREFIX_BOOST_DUST_COST[item.grade][currentBoost];
    if (state.magicDust < cost) return;
    const newItem = { ...item, prefixBoostLevel: currentBoost + 1 };
    set({
      magicDust: state.magicDust - cost,
      inventory: state.inventory.map(i => i.id === itemId ? newItem : i),
    });
    get().saveGame();
  },

  autoEquipBest: () => {
    const state = get();
    const allItems: EquipmentItem[] = [
      ...state.inventory.filter((i): i is EquipmentItem => !!i && !!i.id && !!i.slot),
      ...(Object.values(state.equipped).filter(Boolean) as EquipmentItem[]).filter(i => !!i.id && !!i.slot),
    ];
    const best = calcBestEquipped(allItems);
    const newEquippedIds = new Set(
      (Object.values(best).filter(Boolean) as EquipmentItem[]).map(i => i.id),
    );
    const newInventory = allItems.filter(i => !newEquippedIds.has(i.id));
    set({ equipped: best, inventory: newInventory });
    get().saveGame();
  },

  pullEquipmentGacha: (count, slot) => {
    const state = get();
    const stoneCost = count;
    if (state.magicStones < stoneCost) return [];

    const maxAreaId = state.clearedBossFloors.length > 0
      ? Math.max(...state.clearedBossFloors)
      : 1;
    const gachaFloor = Math.min(maxAreaId * 5, 100);

    const results: EquipmentItem[] = [];
    let newInventory = [...state.inventory];
    let pityCount = state.gachaPityCount;

    for (let i = 0; i < count; i++) {
      const forceRare = pityCount >= 100;
      const item = generateEquipment(gachaFloor, maxAreaId, true, slot, 0, forceRare);
      results.push(item);
      if (item.grade === 'SS' || item.grade === 'SSS') {
        pityCount = 0;
      } else {
        pityCount += 1;
      }
      newInventory.push(item); // ガチャで手動取得したアイテムは上限に関わらず保持
    }

    const ls = state.lifetimeStats;
    set({
      magicStones: state.magicStones - stoneCost,
      inventory: newInventory,
      gachaPityCount: pityCount,
      lifetimeStats: { ...ls, totalGachaPulls: ls.totalGachaPulls + count },
    });
    get().saveGame();
    return results;
  },

  equipArtifact: (id) => {
    const state = get();
    const owned = state.ownedArtifacts.find(a => a.id === id);
    if (!owned) return;
    if (state.equippedArtifactIds.includes(id)) return;
    if (state.equippedArtifactIds.length >= ARTIFACT_SLOT_COUNT) return;
    set({ equippedArtifactIds: [...state.equippedArtifactIds, id] });
    get().saveGame();
  },

  unequipArtifact: (id) => {
    const state = get();
    if (!state.equippedArtifactIds.includes(id)) return;
    set({ equippedArtifactIds: state.equippedArtifactIds.filter(x => x !== id) });
    get().saveGame();
  },

  pullArtifactGacha: (count) => {
    const state = get();
    const stoneCostPer1 = 3;
    if (state.magicStones < stoneCostPer1) return [];

    // グレード出現率（低レア寄り）
    const ARTIFACT_GRADE_WEIGHTS: Record<string, number> = {
      D: 35, C: 28, B: 18, A: 12, S: 5, SS: 1.5, SSS: 0.5,
    };

    function pickWeightedArtifact(pool: typeof ARTIFACT_DATA): typeof ARTIFACT_DATA[number] {
      // 利用可能グレードの重みを合計
      const gradeSet = new Set(pool.map(a => a.grade));
      const totalW = Array.from(gradeSet).reduce((sum, g) => sum + (ARTIFACT_GRADE_WEIGHTS[g] ?? 10), 0);
      const r = Math.random() * totalW;
      let acc = 0;
      let targetGrade = pool[0].grade;
      for (const g of gradeSet) {
        acc += ARTIFACT_GRADE_WEIGHTS[g] ?? 10;
        if (r <= acc) { targetGrade = g; break; }
      }
      const gradePool = pool.filter(a => a.grade === targetGrade);
      return gradePool[Math.floor(Math.random() * gradePool.length)];
    }

    // スタック上限未達のアーティファクトのみ排出対象
    const stackMap = new Map(state.ownedArtifacts.map(a => [a.id, a.stacks]));
    const available = ARTIFACT_DATA.filter(a => (stackMap.get(a.id) ?? 0) < MAX_ARTIFACT_STACKS);
    if (available.length === 0) return [];

    const results: number[] = [];
    const newOwned: typeof state.ownedArtifacts = [...state.ownedArtifacts];

    for (let i = 0; i < count; i++) {
      if (state.magicStones < stoneCostPer1 * (i + 1)) break;
      const currentStackMap = new Map(newOwned.map(a => [a.id, a.stacks]));
      const pool = ARTIFACT_DATA.filter(a => (currentStackMap.get(a.id) ?? 0) < MAX_ARTIFACT_STACKS);
      if (pool.length === 0) break;
      const picked = pickWeightedArtifact(pool);
      const existingIdx = newOwned.findIndex(a => a.id === picked.id);
      if (existingIdx >= 0) {
        newOwned[existingIdx] = { ...newOwned[existingIdx], stacks: newOwned[existingIdx].stacks + 1 };
      } else {
        newOwned.push({ id: picked.id, stacks: 1 });
      }
      results.push(picked.id);
    }

    if (results.length === 0) return [];

    const actualCost = results.length * stoneCostPer1;
    const ls2 = state.lifetimeStats;
    set({
      magicStones: state.magicStones - actualCost,
      ownedArtifacts: newOwned,
      lifetimeStats: { ...ls2, totalGachaPulls: ls2.totalGachaPulls + results.length },
    });
    get().saveGame();
    return results;
  },

  setAutoSellGrades: (grades) => {
    set({ autoSellGrades: grades });
    get().saveGame();
  },

  setAutoDisassembleGrades: (grades) => {
    set({ autoDisassembleGrades: grades });
    get().saveGame();
  },

  setSpeedSettings: (s) => {
    set({ speedSettings: s });
    get().saveGame();
  },

  toggleAutoChain: () => {
    const state = get();
    set({ autoChain: !state.autoChain });
    get().saveGame();
  },

  toggleAutoRepeat: () => {
    const state = get();
    set({ autoRepeat: !state.autoRepeat });
    get().saveGame();
  },

  claimAchievement: (id) => {
    const state = get();
    if (state.claimedAchievementIds.includes(id)) return;
    const { ACHIEVEMENTS } = require('../constants/achievements');
    const def = ACHIEVEMENTS.find((a: any) => a.id === id);
    if (!def) return;
    set({
      magicStones: state.magicStones + def.stoneReward,
      claimedAchievementIds: [...state.claimedAchievementIds, id],
    });
    get().saveGame();
  },
}));
