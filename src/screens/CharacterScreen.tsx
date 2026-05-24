import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, ScrollView, FlatList, TouchableOpacity, Modal, StyleSheet, Animated,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGameStore } from '../store/gameStore';
import { computeStats } from '../engine/stats';
import { StatRow } from '../components/StatRow';
import { GradeTag } from '../components/GradeTag';
import { Colors, FontSize, Spacing, GradeColors } from '../constants/theme';
import { PREFIX_DATA } from '../constants/masterdata';
import { calcRefineMultiplier, calcCombatPower } from '../constants/formulas';
import { formatPrefixEffect } from '../utils/formatPrefixEffect';
import { EquipmentItem, EquipSlotKey } from '../types';
import { slotHasBetter } from '../utils/bestLoadout';

const SLOT_LABELS: Record<EquipSlotKey, string> = {
  Weapon: '武器', ChestArmor: '胸防具', LegArmor: '脚防具',
  Necklace: 'ネック', Ring1: '指輪①', Ring2: '指輪②',
};

const SLOT_ICONS: Record<EquipSlotKey, string> = {
  Weapon: 'sword', ChestArmor: 'shield', LegArmor: 'shoe-print',
  Necklace: 'necklace', Ring1: 'ring', Ring2: 'ring',
};

const SLOTS: EquipSlotKey[] = ['Weapon', 'ChestArmor', 'LegArmor', 'Necklace', 'Ring1', 'Ring2'];

function itemStat(item: EquipmentItem): number {
  const mult = calcRefineMultiplier(item.refineLevel);
  if (item.slot === 'Weapon') return Math.round(item.baseAtk * mult);
  const isAcc = item.slot === 'Necklace' || item.slot === 'Ring';
  if (isAcc && (item.baseHp ?? 0) > 0) return Math.round((item.baseHp ?? 0) * mult);
  return Math.round(item.baseDef * mult);
}

function StatDiff({ diff }: { diff: number }) {
  if (diff === 0) return <Text style={styles.diffNeutral}>±0</Text>;
  return (
    <Text style={diff > 0 ? styles.diffUp : styles.diffDown}>
      {diff > 0 ? `+${diff}` : `${diff}`}
    </Text>
  );
}

// ── アニメーションヘルパー ────────────────────────────────────

function useBounceOnChange(value: number): Animated.Value {
  const scale = useRef(new Animated.Value(1)).current;
  const prev = useRef(value);
  useEffect(() => {
    if (value !== prev.current) {
      prev.current = value;
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.35, useNativeDriver: true, tension: 500, friction: 4 }),
        Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }),
      ]).start();
    }
  }, [value]);
  return scale;
}

function useMountStyle(delay: number): object {
  const opacity   = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(22)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 280, delay, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay, useNativeDriver: true, tension: 90, friction: 9 }),
    ]).start();
  }, []);
  return { opacity, transform: [{ translateY }] };
}

// スロット行：プレス時スケールバウンス
const AnimatedSlotRow: React.FC<{
  active: boolean;
  onPress: () => void;
  children: React.ReactNode;
}> = ({ active, onPress, children }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const pressIn  = () => { if (!active) return; Animated.spring(scale, { toValue: 0.97, useNativeDriver: true, tension: 400, friction: 6 }).start(); };
  const pressOut = () => Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 300, friction: 8 }).start();
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        style={[styles.slotRow, active ? styles.slotTappable : null]}
        onPress={onPress}
        onPressIn={pressIn}
        onPressOut={pressOut}
        activeOpacity={0.85}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};

const AutoEquipBtn: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const handlePress = () => {
    Animated.sequence([
      Animated.spring(scale, { toValue: 0.88, useNativeDriver: true, tension: 500, friction: 5 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }),
    ]).start();
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 100, useNativeDriver: false }),
      Animated.timing(flash, { toValue: 0, duration: 400, useNativeDriver: false }),
    ]).start();
    onPress();
  };
  const bg = flash.interpolate({ inputRange: [0, 1], outputRange: [Colors.accent + '18', Colors.accent + '55'] });
  return (
    <Animated.View style={[styles.autoEquipBtn, { backgroundColor: bg, transform: [{ scale }] }]}>
      <TouchableOpacity onPress={handlePress} activeOpacity={1} style={styles.autoEquipBtnInner}>
        <MaterialCommunityIcons name="lightning-bolt" size={13} color={Colors.accent} />
        <Text style={styles.autoEquipBtnText}>最適装備</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

// ── メインコンポーネント ─────────────────────────────────────

export const CharacterScreen: React.FC = () => {
  const state = useGameStore();
  const stats = computeStats(state);
  const insets = useSafeAreaInsets();
  const [selectingSlot, setSelectingSlot] = useState<EquipSlotKey | null>(null);

  // 戦闘力・ステータスバウンス
  const cp = calcCombatPower(stats);
  const cpScale      = useBounceOnChange(cp);
  const atkScale     = useBounceOnChange(stats.atk);
  const defScale     = useBounceOnChange(stats.def);
  const maxHpScale   = useBounceOnChange(stats.maxHp);
  const speedScale   = useBounceOnChange(stats.speed);
  const critScale    = useBounceOnChange(stats.critRate);
  const critDmgScale = useBounceOnChange(stats.critDmgMult);
  const lifestealScale    = useBounceOnChange(stats.lifestealPct);
  const defPenScale       = useBounceOnChange(stats.defPenetrationPct);

  // カードマウントアニメーション（スタガー）
  const card1 = useMountStyle(0);
  const card2 = useMountStyle(90);
  const card3 = useMountStyle(180);

  // HP バーアニメーション
  const hpPct = Math.max(0, Math.min(100, (state.player.currentHp / stats.maxHp) * 100));
  const hpBarAnim = useRef(new Animated.Value(hpPct)).current;
  useEffect(() => {
    Animated.spring(hpBarAnim, { toValue: hpPct, useNativeDriver: false, tension: 80, friction: 10 }).start();
  }, [hpPct]);

  const candidates = selectingSlot
    ? [...state.inventory]
        .filter(i => (selectingSlot === 'Ring1' || selectingSlot === 'Ring2') ? i.slot === 'Ring' : i.slot === selectingSlot)
        .sort((a, b) => itemStat(b) - itemStat(a))
    : [];

  const currentEquipped = selectingSlot ? state.equipped[selectingSlot] : null;
  const currentStat = currentEquipped ? itemStat(currentEquipped) : 0;

  const handleEquip   = (item: EquipmentItem) => { state.equipItem(item); setSelectingSlot(null); };
  const handleUnequip = () => { if (!selectingSlot) return; state.unequipSlot(selectingSlot); setSelectingSlot(null); };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      {/* 戦闘力・HP */}
      <Animated.View style={[styles.card, card1]}>
        <View style={styles.levelRow}>
          <Text style={styles.levelLabel}>戦闘力</Text>
          <Animated.Text style={[styles.levelValue, { transform: [{ scale: cpScale }] }]}>
            {cp.toLocaleString()}
          </Animated.Text>
          <View style={styles.hpRow}>
            <MaterialCommunityIcons name="heart" size={13} color={Colors.danger} />
            <Text style={styles.hpText}>
              {Math.round(state.player.currentHp).toLocaleString()} / {stats.maxHp.toLocaleString()}
            </Text>
          </View>
        </View>
        <View style={styles.barBg}>
          <Animated.View
            style={[styles.barFill, {
              width: hpBarAnim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
              backgroundColor: hpPct > 50 ? Colors.potion : Colors.danger,
            }]}
          />
        </View>
      </Animated.View>

      {/* ステータス */}
      <Animated.View style={[styles.card, card2]}>
        <Text style={styles.sectionTitle}>ステータス</Text>
        <StatRow label="最大HP"        value={stats.maxHp.toLocaleString()} valueColor="#EF9A9A" animScale={maxHpScale} />
        <StatRow label="攻撃力"        value={stats.atk.toLocaleString()}   valueColor="#90CAF9" animScale={atkScale} />
        <StatRow label="防御力"        value={stats.def.toLocaleString()}   valueColor="#A5D6A7" animScale={defScale} />
        <StatRow label="スピード"      value={stats.speed.toFixed(1)}                            animScale={speedScale} />
        <StatRow label="クリット率"    value={`${(stats.critRate * 100).toFixed(1)}%`}        valueColor={Colors.gold} animScale={critScale} />
        <StatRow label="クリットダメ"  value={`×${stats.critDmgMult.toFixed(2)}`}             valueColor={Colors.gold} animScale={critDmgScale} />
        {stats.lifestealPct > 0 && (
          <StatRow label="ライフスティール" value={`${(stats.lifestealPct * 100).toFixed(1)}%`} valueColor={Colors.danger} animScale={lifestealScale} />
        )}
        {stats.defPenetrationPct > 0 && (
          <StatRow label="防御貫通" value={`${(stats.defPenetrationPct * 100).toFixed(1)}%`} valueColor="#EF5350" animScale={defPenScale} />
        )}
      </Animated.View>

      {/* 装備スロット */}
      <Animated.View style={[styles.card, card3]}>
        <View style={styles.equipHeader}>
          <Text style={[styles.sectionTitle, { marginBottom: 0 }]}>装備 — スロットをタップして変更</Text>
          <AutoEquipBtn onPress={state.autoEquipBest} />
        </View>
        {SLOTS.map(slot => {
          const equipped     = state.equipped[slot];
          const hasInventory = state.inventory.some(i => (slot === 'Ring1' || slot === 'Ring2') ? i.slot === 'Ring' : i.slot === slot);
          const prefix       = equipped?.prefixId ? PREFIX_DATA.find(p => p.id === equipped.prefixId) : null;
          const stat         = equipped ? itemStat(equipped) : null;
          const active       = !!(hasInventory || equipped);
          const hasBetter    = slotHasBetter(state.inventory, state.equipped, slot);

          return (
            <AnimatedSlotRow key={slot} active={active} onPress={() => setSelectingSlot(slot)}>
              <MaterialCommunityIcons
                name={SLOT_ICONS[slot] as any}
                size={15}
                color={equipped ? Colors.textSecondary : Colors.textMuted}
              />
              <Text style={styles.slotLabel}>{SLOT_LABELS[slot]}</Text>
              {hasBetter && (
                <View style={styles.upgradeBadge}>
                  <MaterialCommunityIcons name="arrow-up-bold" size={10} color="#FFF" />
                </View>
              )}

              {equipped ? (
                <View style={styles.equippedInfo}>
                  {/* 1行目: アイテム名 + ステータス */}
                  <View style={styles.nameStatRow}>
                    <Text style={styles.equippedItemName} numberOfLines={1}>
                      {equipped.itemName ?? SLOT_LABELS[slot]}
                    </Text>
                    <Text style={styles.statText}>
                      {equipped.slot === 'Weapon' ? 'ATK'
                        : (equipped.slot === 'Necklace' || equipped.slot === 'Ring') && (equipped.baseHp ?? 0) > 0 ? 'HP' : 'DEF'} {stat}
                    </Text>
                  </View>
                  {/* 2行目: グレード・精錬・フロア・二つ名 */}
                  <View style={styles.metaRow}>
                    <GradeTag grade={equipped.grade} small />
                    {equipped.refineLevel > 0 && <Text style={styles.refineText}>+{equipped.refineLevel}</Text>}
                    <Text style={styles.floorText}>F{equipped.dropFloor}</Text>
                    {prefix && <Text style={[styles.prefixText, { flex: 1 }]} numberOfLines={1}>{prefix.name}</Text>}
                  </View>
                  {/* 3行目: 二つ名効果 */}
                  {prefix && (
                    <Text style={styles.prefixEffectText} numberOfLines={1}>
                      {formatPrefixEffect(prefix.effect as any)}
                    </Text>
                  )}
                </View>
              ) : (
                <Text style={styles.emptySlot}>
                  {hasInventory ? '— タップして装備 —' : '— 未装備 —'}
                </Text>
              )}

              {active && <MaterialCommunityIcons name="chevron-right" size={16} color={Colors.textMuted} />}
            </AnimatedSlotRow>
          );
        })}
      </Animated.View>

      {/* 装備選択モーダル */}
      <Modal
        visible={selectingSlot !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectingSlot(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: insets.bottom + Spacing.md }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <MaterialCommunityIcons
                  name={selectingSlot ? SLOT_ICONS[selectingSlot] as any : 'help'}
                  size={16}
                  color={Colors.textSecondary}
                />
                <Text style={styles.modalTitle}>
                  {selectingSlot ? SLOT_LABELS[selectingSlot] : ''} を選択
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSelectingSlot(null)}>
                <MaterialCommunityIcons name="close" size={20} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {currentEquipped && (
              <View style={styles.currentSection}>
                <Text style={styles.currentLabel}>現在の装備</Text>
                <View style={styles.currentItem}>
                  <GradeTag grade={currentEquipped.grade} small />
                  {currentEquipped.refineLevel > 0 && <Text style={styles.refineText}>+{currentEquipped.refineLevel}</Text>}
                  <Text style={styles.statText}>
                    {currentEquipped.slot === 'Weapon' ? 'ATK'
                      : (currentEquipped.slot === 'Necklace' || currentEquipped.slot === 'Ring') && (currentEquipped.baseHp ?? 0) > 0 ? 'HP' : 'DEF'} {currentStat}
                  </Text>
                  <Text style={styles.floorText}>F{currentEquipped.dropFloor}</Text>
                  {(() => {
                    const p = currentEquipped.prefixId ? PREFIX_DATA.find(x => x.id === currentEquipped.prefixId) : null;
                    return p ? (
                      <View style={styles.prefixBlock}>
                        <Text style={styles.prefixText}>{p.name}</Text>
                        <Text style={styles.prefixEffectText}>{formatPrefixEffect(p.effect as any)}</Text>
                      </View>
                    ) : null;
                  })()}
                  <TouchableOpacity style={styles.unequipBtn} onPress={handleUnequip}>
                    <Text style={styles.unequipText}>外す</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {candidates.length === 0 ? (
              <Text style={styles.noCandidates}>倉庫に該当装備がありません</Text>
            ) : (
              <FlatList
                data={candidates}
                keyExtractor={i => i.id}
                style={styles.candidateList}
                renderItem={({ item }) => {
                  const stat = itemStat(item);
                  const diff = stat - currentStat;
                  const prefix = item.prefixId ? PREFIX_DATA.find(p => p.id === item.prefixId) : null;
                  const isEquipped = currentEquipped?.id === item.id;
                  return (
                    <TouchableOpacity
                      style={[styles.candidateRow, isEquipped && styles.candidateEquipped]}
                      onPress={() => !isEquipped && handleEquip(item)}
                      activeOpacity={isEquipped ? 1 : 0.7}
                    >
                      <View style={styles.candidateLeft}>
                        <View style={styles.candidateTop}>
                          <GradeTag grade={item.grade} small />
                          {item.refineLevel > 0 && <Text style={styles.refineText}>+{item.refineLevel}</Text>}
                          <Text style={styles.statText}>
                            {item.slot === 'Weapon' ? 'ATK'
                              : (item.slot === 'Necklace' || item.slot === 'Ring') && (item.baseHp ?? 0) > 0 ? 'HP' : 'DEF'} {stat}
                          </Text>
                          <StatDiff diff={diff} />
                          <Text style={styles.floorText}>F{item.dropFloor}</Text>
                        </View>
                        {prefix && (
                          <View style={styles.prefixBlock}>
                            <Text style={styles.prefixText}>{prefix.name}</Text>
                            <Text style={styles.prefixEffectText}>{formatPrefixEffect(prefix.effect as any)}</Text>
                          </View>
                        )}
                      </View>
                      {isEquipped ? (
                        <Text style={styles.equippedBadge}>装備中</Text>
                      ) : (
                        <View style={styles.equipBtn}>
                          <Text style={styles.equipBtnText}>装備</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 8,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  levelLabel: { color: Colors.textSecondary, fontSize: FontSize.sm },
  levelValue: { color: Colors.gold, fontSize: FontSize.xxl, fontWeight: 'bold' },
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 4 },
  hpText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  barBg: { height: 5, backgroundColor: Colors.surfaceElevated, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
  sectionTitle: {
    color: Colors.textSecondary,
    fontSize: FontSize.xs,
    letterSpacing: 1,
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  slotTappable: {},
  equipHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm },
  autoEquipBtn: { borderRadius: 6, borderWidth: 1, borderColor: Colors.accent, overflow: 'hidden' },
  autoEquipBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: Spacing.sm, paddingVertical: 4 },
  autoEquipBtnText: { color: Colors.accent, fontSize: FontSize.xs, fontWeight: '700' },
  upgradeBadge: {
    backgroundColor: Colors.potion,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotLabel: { color: Colors.textSecondary, fontSize: FontSize.xs, width: 44 },
  emptySlot: { color: Colors.textMuted, fontSize: FontSize.xs, flex: 1 },
  equippedInfo: { flex: 1, gap: 2 },
  nameStatRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  refineText: { color: Colors.magicDust, fontSize: FontSize.xs, fontWeight: 'bold' },
  equippedItemName: { color: Colors.textPrimary, fontSize: FontSize.xs, fontWeight: '700', flex: 1 },
  statText: { color: Colors.textSecondary, fontSize: FontSize.xs, fontWeight: '600', flexShrink: 0 },
  floorText: { color: Colors.textMuted, fontSize: FontSize.xs },
  prefixBlock: { marginTop: 1 },
  prefixText: { color: Colors.magicStone, fontSize: FontSize.xs },
  prefixEffectText: { color: Colors.magicStone, fontSize: FontSize.xs, opacity: 0.75 },
  // modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: Colors.surfaceElevated,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    maxHeight: '80%',
    borderTopWidth: 1,
    borderColor: Colors.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  modalTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modalTitle: { color: Colors.textPrimary, fontSize: FontSize.md, fontWeight: 'bold' },
  currentSection: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 6,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  currentLabel: { color: Colors.textMuted, fontSize: FontSize.xs, marginBottom: 4 },
  currentItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  unequipBtn: {
    marginLeft: 'auto',
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  unequipText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  noCandidates: {
    color: Colors.textMuted,
    fontSize: FontSize.sm,
    textAlign: 'center',
    paddingVertical: Spacing.xl,
  },
  candidateList: { flexGrow: 0 },
  candidateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: Spacing.sm,
  },
  candidateEquipped: { opacity: 0.5 },
  candidateLeft: { flex: 1 },
  candidateTop: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  diffUp:      { color: Colors.potion, fontSize: FontSize.xs, fontWeight: 'bold' },
  diffDown:    { color: Colors.danger, fontSize: FontSize.xs, fontWeight: 'bold' },
  diffNeutral: { color: Colors.textMuted, fontSize: FontSize.xs },
  equippedBadge: { color: Colors.textMuted, fontSize: FontSize.xs },
  equipBtn: {
    backgroundColor: Colors.accent + '15',
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  equipBtnText: { color: Colors.accent, fontSize: FontSize.xs, fontWeight: '600' },
});
