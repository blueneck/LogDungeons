import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { EquipmentItem } from '../types';
import { GradeTag } from './GradeTag';
import { Colors, FontSize, Spacing } from '../constants/theme';
import { PREFIX_DATA } from '../constants/masterdata';
import { calcRefineMultiplier } from '../constants/formulas';

interface Props {
  item: EquipmentItem;
  onPress?: () => void;
  compact?: boolean;
}

const SLOT_LABELS: Record<string, string> = {
  Weapon: '武器', ChestArmor: '胸防具', LegArmor: '脚防具',
  Necklace: 'ネック', Ring: '指輪',
};

export const EquipmentCard: React.FC<Props> = ({ item, onPress, compact }) => {
  const prefix = item.prefixId ? PREFIX_DATA.find(p => p.id === item.prefixId) : null;
  const refineMult = calcRefineMultiplier(item.refineLevel);
  const isAccessory = item.slot === 'Necklace' || item.slot === 'Ring';
  const stat = item.slot === 'Weapon'
    ? `ATK ${Math.round(item.baseAtk * refineMult)}`
    : isAccessory && (item.baseHp ?? 0) > 0
      ? `HP +${Math.round((item.baseHp ?? 0) * refineMult)}`
      : `DEF ${Math.round(item.baseDef * refineMult)}`;
  const refText = item.refineLevel > 0 ? ` +${item.refineLevel}` : '';

  return (
    <TouchableOpacity
      style={[styles.card, compact && styles.compact]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.header}>
        <GradeTag grade={item.grade} small={compact} />
        <Text style={styles.slot}>{SLOT_LABELS[item.slot]}</Text>
        {item.refineLevel > 0 && <Text style={styles.refine}>{refText}</Text>}
      </View>
      {item.itemName && <Text style={styles.itemName}>{item.itemName}</Text>}
      {prefix && <Text style={styles.prefix}>{prefix.name}</Text>}
      <Text style={styles.stat}>{stat}</Text>
      <Text style={styles.floor}>F{item.dropFloor}</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#161616',
    borderWidth: 1,
    borderColor: '#2A2A2A',
    borderRadius: 6,
    padding: Spacing.sm,
    marginVertical: 2,
    marginHorizontal: 4,
  },
  compact: {
    padding: Spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slot: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
  },
  refine: {
    color: '#4FC3F7',
    fontSize: FontSize.xs,
    fontWeight: 'bold',
  },
  itemName: {
    color: Colors.textPrimary,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  prefix: {
    color: '#CE93D8',
    fontSize: FontSize.xs,
    marginTop: 1,
  },
  stat: {
    color: Colors.textPrimary,
    fontSize: FontSize.sm,
    fontWeight: '600',
    marginTop: 2,
  },
  floor: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
});
