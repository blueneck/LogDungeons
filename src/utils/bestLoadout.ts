import { EquipmentItem, EquipSlotKey, EquippedGear } from '../types';
import { calcRefineMultiplier } from '../constants/formulas';

export function itemStatValue(item: EquipmentItem): number {
  const mult = calcRefineMultiplier(item.refineLevel);
  if (item.slot === 'Weapon') return Math.round(item.baseAtk * mult);
  if (item.slot === 'Necklace' || item.slot === 'Ring') {
    if ((item.baseHp ?? 0) > 0) return Math.round((item.baseHp ?? 0) * mult);
    return Math.round(item.baseDef * mult);
  }
  return Math.round(item.baseDef * mult);
}

// 利用可能な全アイテム（inventory + equipped）から最強ロードアウトを計算
export function calcBestEquipped(availableItems: EquipmentItem[]): EquippedGear {
  const result: EquippedGear = {
    Weapon: null, ChestArmor: null, LegArmor: null,
    Necklace: null, Ring1: null, Ring2: null,
  };

  for (const slot of ['Weapon', 'ChestArmor', 'LegArmor', 'Necklace'] as const) {
    const candidates = availableItems.filter(i => i.slot === slot);
    if (candidates.length === 0) continue;
    result[slot] = candidates.reduce((a, b) => itemStatValue(a) >= itemStatValue(b) ? a : b);
  }

  const rings = availableItems
    .filter(i => i.slot === 'Ring')
    .sort((a, b) => itemStatValue(b) - itemStatValue(a));
  result.Ring1 = rings[0] ?? null;
  result.Ring2 = rings[1] ?? null;

  return result;
}

// 指定スロットに倉庫内でより強いアイテムがあるか判定
export function slotHasBetter(
  inventory: EquipmentItem[],
  equipped: EquippedGear,
  slot: EquipSlotKey,
): boolean {
  const currentItem = equipped[slot];
  const currentStat = currentItem ? itemStatValue(currentItem) : -1;
  const invSlot = (slot === 'Ring1' || slot === 'Ring2') ? 'Ring' : slot;

  const equippedRingIds = new Set([
    equipped.Ring1?.id,
    equipped.Ring2?.id,
  ].filter(Boolean) as string[]);

  return inventory.some(i => {
    if (i.slot !== invSlot) return false;
    if (i.id === currentItem?.id) return false;
    if ((slot === 'Ring1' || slot === 'Ring2') && equippedRingIds.has(i.id)) return false;
    return itemStatValue(i) > currentStat;
  });
}

export function hasAnyBetterItem(
  inventory: EquipmentItem[],
  equipped: EquippedGear,
): boolean {
  const slots: EquipSlotKey[] = ['Weapon', 'ChestArmor', 'LegArmor', 'Necklace', 'Ring1', 'Ring2'];
  return slots.some(s => slotHasBetter(inventory, equipped, s));
}
