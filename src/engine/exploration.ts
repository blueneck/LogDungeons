const uuidv4 = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
import { GameState, ExpeditionState, LogEntry, AreaType, EquipmentItem, ExpeditionOutcome } from '../types';
import { ComputedStats } from '../types';
import { AREAS, PREFIX_DATA } from '../constants/masterdata';
import { AREA_EQUIPMENT } from '../constants/areaEquipment';
import {
  calcDropAtk, calcDropDef, calcEnemyGold,
  BASE_STEP_INTERVAL_MS, MIN_STEP_INTERVAL_MS,
  GRADE_INDEX, GRADES,
  DISASSEMBLE_DUST, DISASSEMBLE_STONES, calcMaxInventory, calcSellPrice,
  RARITY_MULTIPLIERS, calcArtifactStackMult,
} from '../constants/formulas';
import { Grade, EquipmentSlot } from '../types';

const AREA_TYPE_WEIGHTS: AreaType[] = [
  'QuietPassage', 'QuietPassage', 'QuietPassage',
  'MonsterDen',   'MonsterDen',   'MonsterDen',
  'GoldenVein',   'GoldenVein',
  'HealingSpring','HealingSpring',
  'EliteHunting',
  'MysticLibrary',
  'CursedSwamp',
  'AncientRuins',
];

const EVENT_PROBS: Record<AreaType, { move: number; enemy: number; treasure: number; spring: number }> = {
  QuietPassage:  { move: 0.75, enemy: 0.20, treasure: 0.05, spring: 0.00 },
  MonsterDen:    { move: 0.25, enemy: 0.70, treasure: 0.05, spring: 0.00 },
  GoldenVein:    { move: 0.40, enemy: 0.20, treasure: 0.40, spring: 0.00 },
  HealingSpring: { move: 0.55, enemy: 0.10, treasure: 0.10, spring: 0.25 },
  EliteHunting:  { move: 0.15, enemy: 0.75, treasure: 0.10, spring: 0.00 },
  MysticLibrary: { move: 0.50, enemy: 0.15, treasure: 0.20, spring: 0.15 },
  CursedSwamp:   { move: 0.20, enemy: 0.65, treasure: 0.10, spring: 0.05 },
  AncientRuins:  { move: 0.30, enemy: 0.15, treasure: 0.45, spring: 0.10 },
};

function randomAreaType(): AreaType {
  return AREA_TYPE_WEIGHTS[Math.floor(Math.random() * AREA_TYPE_WEIGHTS.length)];
}

export function calcStepIntervalMs(state: GameState, stats: ComputedStats, areaType: AreaType): number {
  const base = state.speedSettings?.baseStepMs ?? BASE_STEP_INTERVAL_MS;
  const minMs = state.speedSettings?.minStepMs ?? MIN_STEP_INTERVAL_MS;
  let interval = base;
  interval -= state.upgrades.explorationBootsLevel * 100;
  const artSt = (id: number): number => {
    if (!state.equippedArtifactIds.includes(id)) return 0;
    return state.ownedArtifacts.find(a => a.id === id)?.stacks ?? 0;
  };
  const s1   = artSt(1);   if (s1   > 0) interval -= Math.round(20  * calcArtifactStackMult(s1));
  const s49  = artSt(49);  if (s49  > 0) interval -= Math.round(30  * calcArtifactStackMult(s49));
  const s75  = artSt(75);  if (s75  > 0) interval -= Math.round(50  * calcArtifactStackMult(s75));
  const s94  = artSt(94);  if (s94  > 0) interval -= Math.round(80  * calcArtifactStackMult(s94));
  const s98  = artSt(98);  if (s98  > 0) interval -= Math.round(100 * calcArtifactStackMult(s98));
  const s100 = artSt(100); if (s100 > 0) interval -= Math.round(150 * calcArtifactStackMult(s100));
  return Math.max(minMs, interval);
}

export function startExpedition(state: GameState, areaId: number, stats: ComputedStats): GameState {
  const area = AREAS.find(a => a.id === areaId);
  if (!area) return state;

  const areaType = randomAreaType();
  const stepIntervalMs = calcStepIntervalMs(state, stats, areaType);

  const initLog: LogEntry = {
    id: uuidv4(),
    type: 'system',
    text: `── ${area.name} への探索を開始。【${areaTypeLabel(areaType)}】`,
  };

  const expedition: ExpeditionState = {
    areaId,
    currentFloor: area.floorMin,
    areaType,
    log: [initLog],
    combat: null,
    isActive: true,
    stepIntervalMs,
    goldEarned: 0,
    stonesEarned: 0,
    enemiesDefeated: 0,
    itemsFound: [],
    outcome: null,
  };

  return { ...state, expedition };
}

export const AREA_TYPE_LABELS: Record<AreaType, string> = {
  QuietPassage:  '平穏な通路',
  MonsterDen:    '魔物の巣',
  GoldenVein:    '黄金の埋蔵地',
  HealingSpring: '癒やしの泉',
  EliteHunting:  '強敵の狩場',
  MysticLibrary: '神秘の書庫',
  CursedSwamp:   '呪われた沼',
  AncientRuins:  '古代遺跡',
};

function areaTypeLabel(t: AreaType): string {
  return AREA_TYPE_LABELS[t];
}

export function rollEventType(areaType: AreaType, chestDropPct = 0): 'move' | 'enemy' | 'treasure' | 'spring' {
  const base = EVENT_PROBS[areaType];
  const bonus = Math.min(chestDropPct, base.move);
  const move = base.move - bonus;
  const treasure = base.treasure + bonus;
  const r = Math.random();
  if (r < move) return 'move';
  if (r < move + base.enemy) return 'enemy';
  if (r < move + base.enemy + treasure) return 'treasure';
  return 'spring';
}

const GRADE_DROP_WEIGHTS = [
  { grade: 'E' as Grade, weight: 35 },
  { grade: 'D' as Grade, weight: 30 },
  { grade: 'C' as Grade, weight: 18 },
  { grade: 'B' as Grade, weight: 10 },
  { grade: 'A' as Grade, weight: 4 },
  { grade: 'S' as Grade, weight: 2 },
  { grade: 'SS' as Grade, weight: 0.75 },
  { grade: 'SSS' as Grade, weight: 0.25 },
];

export function rollEquipmentGrade(highRareDropBonus = 0): Grade {
  const weights = highRareDropBonus > 0
    ? GRADE_DROP_WEIGHTS.map(g =>
        (g.grade === 'SS' || g.grade === 'SSS')
          ? { ...g, weight: g.weight * (1 + highRareDropBonus) }
          : g
      )
    : GRADE_DROP_WEIGHTS;
  const total = weights.reduce((s, g) => s + g.weight, 0);
  let r = Math.random() * total;
  for (const { grade, weight } of weights) {
    r -= weight;
    if (r <= 0) return grade;
  }
  return 'E';
}

const PREFIX_GRADE_WEIGHTS = [
  { grade: 'E' as Grade, weight: 18 },
  { grade: 'D' as Grade, weight: 18 },
  { grade: 'C' as Grade, weight: 24 },
  { grade: 'B' as Grade, weight: 20 },
  { grade: 'A' as Grade, weight: 12 },
  { grade: 'S' as Grade, weight: 5 },
  { grade: 'SS' as Grade, weight: 2 },
  { grade: 'SSS' as Grade, weight: 1 },
];

function rollPrefixGrade(): Grade {
  const total = PREFIX_GRADE_WEIGHTS.reduce((s, g) => s + g.weight, 0);
  let r = Math.random() * total;
  for (const { grade, weight } of PREFIX_GRADE_WEIGHTS) {
    r -= weight;
    if (r <= 0) return grade;
  }
  return 'E';
}

function rollPrefix(slot: EquipmentSlot, fromGacha: boolean): string | null {
  const chance = slot === 'Weapon' && fromGacha ? 0.60 :
                 fromGacha ? 0.60 : 0.30;
  if (Math.random() > chance) return null;

  const prefixGrade = rollPrefixGrade();
  const candidates = PREFIX_DATA.filter(
    p => p.grade === prefixGrade && p.targetSlots.includes(slot)
  );
  if (candidates.length === 0) return null;

  const totalWeight = candidates.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * totalWeight;
  for (const p of candidates) {
    r -= p.weight;
    if (r <= 0) return p.id;
  }
  return candidates[0].id;
}

function extractSellPricePct(effect: { type: string; value?: number; effects?: any[] }): number {
  if (effect.type === 'sell_price_pct') return effect.value ?? 0;
  if (effect.type === 'multi' && effect.effects) {
    return effect.effects.reduce((sum: number, e: any) => sum + extractSellPricePct(e), 0);
  }
  return 0;
}

export function getItemSellPricePct(prefixId: string | null): number {
  if (!prefixId) return 0;
  const prefix = PREFIX_DATA.find(p => p.id === prefixId);
  return prefix ? extractSellPricePct(prefix.effect) : 0;
}

export function generateEquipment(floor: number, areaId: number, fromGacha = false, forcedSlot?: EquipmentSlot, highRareDropBonus = 0, forceRarePull = false): EquipmentItem {
  const slots: EquipmentSlot[] = ['Weapon', 'ChestArmor', 'LegArmor', 'Necklace', 'Ring', 'Ring'];
  const slot = forcedSlot ?? slots[Math.floor(Math.random() * slots.length)];
  const grade = forceRarePull
    ? (Math.random() < 0.75 ? 'SS' : 'SSS')
    : rollEquipmentGrade(highRareDropBonus);
  const prefixId = rollPrefix(slot, fromGacha);

  // 名前: areaId が有効ならエリア別テンプレートから取得（ガチャでも適用）
  const nameEquip = AREA_EQUIPMENT.find(e => e.areaId === areaId) ?? null;
  const useA = Math.random() < 0.5;
  const itemName: string | undefined = nameEquip
    ? slot === 'Weapon'     ? (useA ? nameEquip.weapon.nameA : nameEquip.weapon.nameB)
    : slot === 'ChestArmor' ? (useA ? nameEquip.chest.nameA  : nameEquip.chest.nameB)
    : slot === 'LegArmor'   ? (useA ? nameEquip.legs.nameA   : nameEquip.legs.nameB)
    : slot === 'Necklace'   ? (useA ? nameEquip.neck.nameA   : nameEquip.neck.nameB)
    :                         (useA ? nameEquip.ring.nameA   : nameEquip.ring.nameB)
    : undefined;

  // ダンジョンドロップ: エリアテンプレートのスタットを使用
  const areaEquip = !fromGacha ? nameEquip : null;
  if (areaEquip) {
    const mult = RARITY_MULTIPLIERS[grade];
    const baseAtk = slot === 'Weapon'     ? Math.round(areaEquip.weapon.baseAtk * mult) : 0;
    const baseDef = slot === 'ChestArmor' ? Math.round(areaEquip.chest.baseDef * mult)
                  : slot === 'LegArmor'   ? Math.round(areaEquip.legs.baseDef  * mult) : 0;
    const baseHp  = slot === 'Necklace'   ? Math.round(areaEquip.neck.baseHp * mult)
                  : slot === 'Ring' ? Math.round(areaEquip.ring.baseHp * mult) : 0;
    return { id: uuidv4(), slot, grade, dropFloor: floor, refineLevel: 0, prefixId, itemName, baseAtk, baseDef, baseHp };
  }

  // ガチャ or フォールバック: 計算式ベースのスタット
  return {
    id: uuidv4(),
    slot,
    grade,
    dropFloor: floor,
    refineLevel: 0,
    prefixId,
    itemName,
    baseAtk: slot === 'Weapon' ? calcDropAtk(floor, grade) : 0,
    baseDef: slot !== 'Weapon' && slot !== 'Necklace' && slot !== 'Ring'
      ? calcDropDef(floor, grade) : 0,
    baseHp: 0,
  };
}

export function addLogEntry(expedition: ExpeditionState, entry: Omit<LogEntry, 'id'>): ExpeditionState {
  const newLog = [...expedition.log, { ...entry, id: uuidv4() }].slice(-200);
  return { ...expedition, log: newLog };
}

export function processCombatResult(
  state: GameState,
  stats: ComputedStats,
): GameState {
  const exp = state.expedition;
  if (!exp || !exp.combat || !exp.combat.isFinished) return state;

  const combat = exp.combat;
  const ef = (exp.areaId - 1) * 5 + exp.currentFloor;

  if (!combat.playerWon) {
    // 全滅
    const defeatEntries = combat.combatLog.map((cl, idx) => ({
      id: cl.id ?? `cl-${exp.areaId}-${exp.currentFloor}-${cl.turn}-${cl.actor}-${idx}`,
      type: 'combat' as const,
      text: cl.text,
    }));
    const defeatLog = [...exp.log, ...defeatEntries].slice(-200);
    let expedition = { ...exp, log: defeatLog };
    expedition = addLogEntry(expedition, { type: 'system', text: `── 力尽きた。意識を失い、街へ運ばれた。` });
    expedition = { ...expedition, combat: null, isActive: false, outcome: 'defeated' };
    return {
      ...state,
      player: { ...state.player, currentHp: stats.maxHp },
      expedition,
    };
  }

  // 勝利
  const goldEarned = Math.round(calcEnemyGold(ef) * (1 + stats.goldPct));

  let nextPlayer = { ...state.player };
  nextPlayer.currentHp = combat.playerHpCurrent;

  // アーティファクト35: 5%の確率で魔粉 +1
  let bonusDust = 0;
  const art35St = state.equippedArtifactIds.includes(35)
    ? (state.ownedArtifacts.find(a => a.id === 35)?.stacks ?? 0) : 0;
  if (art35St > 0 && Math.random() < 0.05 * calcArtifactStackMult(art35St)) {
    bonusDust = 1;
  }

  // 魔石ドロップ（通常: magicAffinityLevel で上昇、ボス確定）
  const magicBonus = (state.upgrades.magicAffinityLevel ?? 0) * 0.05;
  const stoneDropChance = combat.isBoss ? 1.00 : Math.min(0.90, 0.10 + magicBonus);
  const stoneDropAmt = Math.random() < stoneDropChance ? (combat.isBoss ? 5 : 1) : 0;

  // combatLog を exp.log に一括転送
  let expedition = exp;
  {
    const combatEntries = combat.combatLog.map((cl, idx) => ({
      id: cl.id ?? `cl-${exp.areaId}-${exp.currentFloor}-${cl.turn}-${cl.actor}-${idx}`,
      type: 'combat' as const,
      text: cl.text,
    }));
    const merged = [...expedition.log, ...combatEntries].slice(-200);
    expedition = { ...expedition, log: merged };
  }

  const stoneText = stoneDropAmt > 0 ? ` / 宝石 +${stoneDropAmt}` : '';
  const logText = combat.isBoss
    ? `【BOSS撃破】 Gold +${goldEarned.toLocaleString()}${stoneText}`
    : `撃破！ Gold +${goldEarned.toLocaleString()}${stoneText}`;

  expedition = addLogEntry(expedition, { type: 'combat', text: logText });

  // ボス撃破時：エリア解放
  let newUnlocked = [...state.unlockedAreaIds];
  let newClearedBoss = [...state.clearedBossFloors];

  if (combat.isBoss) {
    newClearedBoss = newClearedBoss.includes(exp.areaId) ? newClearedBoss : [...newClearedBoss, exp.areaId];
    const currentArea = AREAS.find(a => a.id === exp.areaId);
    if (currentArea) {
      const nextAreaId = currentArea.id + 1;
      if (nextAreaId <= 20 && !newUnlocked.includes(nextAreaId)) {
        newUnlocked = [...newUnlocked, nextAreaId];
        expedition = addLogEntry(expedition, {
          type: 'system',
          text: `エリア解放！「${AREAS.find(a => a.id === nextAreaId)?.name}」が探索可能になった。`,
        });
      }
    }
  }

  // ボス撃破でエリアクリア、それ以外は次のフロアへ
  const area = AREAS.find(a => a.id === exp.areaId);
  const isAreaClear = combat.isBoss;

  // 討伐・Gold・魔石 累積
  expedition = {
    ...expedition,
    goldEarned: expedition.goldEarned + goldEarned,
    stonesEarned: expedition.stonesEarned + stoneDropAmt,
    enemiesDefeated: expedition.enemiesDefeated + 1,
  };

  if (isAreaClear) {
    expedition = addLogEntry(expedition, { type: 'system', text: `── エリアクリア！街へ帰還する。` });
    expedition = { ...expedition, combat: null, isActive: false, outcome: 'clear' };
    nextPlayer.currentHp = stats.maxHp;
  } else {
    expedition = { ...expedition, combat: null };
  }

  return {
    ...state,
    player: nextPlayer,
    gold: state.gold + goldEarned,
    magicStones: state.magicStones + stoneDropAmt,
    magicDust: state.magicDust + bonusDust,
    expedition,
    unlockedAreaIds: newUnlocked,
    clearedBossFloors: newClearedBoss,
  };
}

export function processTreasure(state: GameState, floor: number, areaId: number, highRareDropBonus = 0): GameState {
  const exp = state.expedition;
  if (!exp) return state;

  const ef = (areaId - 1) * 5 + floor;
  const item = generateEquipment(floor, areaId, false, undefined, highRareDropBonus);
  const prefixDef = item.prefixId ? PREFIX_DATA.find(p => p.id === item.prefixId) : null;
  const prefixText = prefixDef ? prefixDef.name + ' ' : '';
  const slotLabel: Record<EquipmentSlot, string> = {
    Weapon: '武器', ChestArmor: '胸防具', LegArmor: '脚防具',
    Necklace: 'ネックレス', Ring: '指輪',
  };
  const isAccessory = item.slot === 'Necklace' || item.slot === 'Ring';
  const statText = item.slot === 'Weapon'
    ? `ATK+${item.baseAtk}`
    : isAccessory && (item.baseHp ?? 0) > 0
      ? `HP+${item.baseHp}`
      : `DEF+${item.baseDef}`;
  const nameText = item.itemName ? `${item.itemName} ` : '';
  const logBase = `宝箱！ [${item.grade}] ${prefixText}${nameText}${slotLabel[item.slot]} (${statText})`;

  // 魔石ドロップ（宝箱は必ず1〜5個）
  const stoneDrop = Math.floor(Math.random() * 5) + 1;
  const stoneText = `  宝石 +${stoneDrop}`;

  // オート分解チェック
  if (state.autoDisassembleGrades.includes(item.grade)) {
    const dust = DISASSEMBLE_DUST[item.grade];
    const expedition = addLogEntry(
      { ...exp, stonesEarned: exp.stonesEarned + stoneDrop },
      { type: 'treasure', text: `${logBase} → 自動分解 +${dust}精霊粉${stoneText}` },
    );
    return { ...state, magicDust: state.magicDust + dust, magicStones: state.magicStones + stoneDrop, expedition };
  }

  const itemSellPricePct = getItemSellPricePct(item.prefixId);

  // オート売却チェック
  if (state.autoSellGrades.includes(item.grade)) {
    const sellPrice = Math.round(calcSellPrice(ef, item.grade, 0, !!prefixDef) * (1 + itemSellPricePct));
    const expedition = addLogEntry(
      { ...exp, stonesEarned: exp.stonesEarned + stoneDrop },
      { type: 'treasure', text: `${logBase} → 自動売却 +${sellPrice.toLocaleString()}G${stoneText}` },
    );
    return { ...state, gold: state.gold + sellPrice, magicStones: state.magicStones + stoneDrop, expedition };
  }

  // 倉庫満杯チェック（満杯なら自動売却してゴールドを付与）
  const maxInv = calcMaxInventory(state.inventoryExpansionLevel ?? 0, state.equippedArtifactIds.includes(4));
  if (state.inventory.length >= maxInv) {
    const sellPrice = Math.round(calcSellPrice(ef, item.grade, 0, !!prefixDef) * (1 + itemSellPricePct));
    const baseExp = {
      ...exp,
      stonesEarned: exp.stonesEarned + stoneDrop,
      autoSoldCount: (exp.autoSoldCount ?? 0) + 1,
    };
    const expedition = addLogEntry(
      addLogEntry(baseExp, { type: 'treasure', text: `${logBase}${stoneText}` }),
      { type: 'system', text: `倉庫満杯のため自動売却。+${sellPrice.toLocaleString()}G` },
    );
    return { ...state, gold: state.gold + sellPrice, magicStones: state.magicStones + stoneDrop, expedition };
  }

  const expedition = addLogEntry(
    { ...exp, itemsFound: [...exp.itemsFound, item], stonesEarned: exp.stonesEarned + stoneDrop },
    { type: 'treasure', text: `${logBase} を入手。${stoneText}` },
  );
  return { ...state, inventory: [...state.inventory, item], magicStones: state.magicStones + stoneDrop, expedition };
}

export function endExpedition(state: GameState): GameState {
  if (!state.expedition) return state;
  return { ...state, expedition: null };
}
