import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, FlatList, Modal, StyleSheet, ScrollView, Switch, Animated,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useGameStore } from '../store/gameStore';
import { StatRow } from '../components/StatRow';
import { EquipmentItem, EquipmentSlot, EquipSlotKey, Grade } from '../types';
import { Colors, FontSize, Spacing, GradeColors } from '../constants/theme';
import { PREFIX_DATA } from '../constants/masterdata';
import {
  calcSellPrice, calcRefineCost, calcRerollCost, calcRefineMultiplier,
  DISASSEMBLE_DUST, calcMaxInventory,
  PREFIX_BOOST_DUST_COST, PREFIX_BOOST_MAX,
} from '../constants/formulas';
import { formatPrefixEffect } from '../utils/formatPrefixEffect';
import { computeStats } from '../engine/stats';

type FilterSlot = 'All' | EquipmentSlot;
type SortOption = 'grade' | 'stat' | 'refine';

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  Weapon: '武器', ChestArmor: '胸', LegArmor: '脚',
  Necklace: 'ネック', Ring: '指輪',
};

const SLOT_ICONS: Record<EquipmentSlot, string> = {
  Weapon: 'sword', ChestArmor: 'shield', LegArmor: 'shoe-formal',
  Necklace: 'necklace', Ring: 'ring',
};

const FILTER_CHIPS: { label: string; value: FilterSlot }[] = [
  { label: '全て', value: 'All' },
  { label: '武器', value: 'Weapon' },
  { label: '胸', value: 'ChestArmor' },
  { label: '脚', value: 'LegArmor' },
  { label: 'ネック', value: 'Necklace' },
  { label: '指輪', value: 'Ring' },
];

const GRADE_ORDER = ['SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E'];

function itemStat(item: EquipmentItem): number {
  const mult = calcRefineMultiplier(item.refineLevel);
  if (item.slot === 'Weapon') return Math.round(item.baseAtk * mult);
  const isAcc = item.slot === 'Necklace' || item.slot === 'Ring';
  if (isAcc && (item.baseHp ?? 0) > 0) return Math.round((item.baseHp ?? 0) * mult);
  return Math.round(item.baseDef * mult);
}

const ALL_GRADES: Grade[] = ['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];

// SS/SSSグレードバッジ：シマーグロー
const AnimatedGradeBadge: React.FC<{ grade: Grade }> = ({ grade }) => {
  const isRare = grade === 'SS' || grade === 'SSS';
  const shimmer = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isRare) return;
    Animated.loop(Animated.sequence([
      Animated.timing(shimmer, { toValue: 1, duration: 900, useNativeDriver: false }),
      Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: false }),
    ])).start();
  }, []);
  const bg = isRare
    ? shimmer.interpolate({ inputRange: [0, 1], outputRange: [GradeColors[grade] + '12', GradeColors[grade] + '40'] })
    : Colors.surface;
  return (
    <Animated.View style={[styles.gradeBadge, { borderColor: GradeColors[grade], backgroundColor: bg }]}>
      <Text style={[styles.gradeText, { color: GradeColors[grade] }]}>{grade}</Text>
    </Animated.View>
  );
};

// 一括操作バー：下からスライドアップ
const BulkActionBar: React.FC<{ onDisassemble: () => void; onSell: () => void }> = ({ onDisassemble, onSell }) => {
  const slideAnim   = useRef(new Animated.Value(64)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideAnim,   { toValue: 0, useNativeDriver: true, tension: 120, friction: 10 }),
      Animated.timing(opacityAnim, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View style={[styles.bulkBar, { opacity: opacityAnim, transform: [{ translateY: slideAnim }] }]}>
      <TouchableOpacity style={[styles.bulkBtn, { backgroundColor: Colors.potion + '18', borderColor: Colors.potion }]} onPress={onDisassemble}>
        <MaterialCommunityIcons name="hammer" size={16} color={Colors.potion} />
        <Text style={[styles.bulkBtnText, { color: Colors.potion }]}>一括分解</Text>
      </TouchableOpacity>
      <TouchableOpacity style={[styles.bulkBtn, { backgroundColor: Colors.gold + '18', borderColor: Colors.gold }]} onPress={onSell}>
        <MaterialCommunityIcons name="gold" size={16} color={Colors.gold} />
        <Text style={[styles.bulkBtnText, { color: Colors.gold }]}>一括売却</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const AnimatedItemRow: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(-16)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, useNativeDriver: true, tension: 160, friction: 12 }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
};

const AnimatedChip: React.FC<{
  label: string;
  active: boolean;
  onPress: () => void;
  activeStyle: object;
  activeTextStyle: object;
  baseStyle: object;
  baseTextStyle: object;
}> = ({ label, active, onPress, activeStyle, activeTextStyle, baseStyle, baseTextStyle }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn  = () => Animated.spring(scale, { toValue: 0.88, useNativeDriver: true, tension: 400, friction: 6 }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }).start();
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        style={[baseStyle, active && activeStyle]}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        activeOpacity={1}
      >
        <Text style={[baseTextStyle, active && activeTextStyle]}>{label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

export const InventoryScreen: React.FC = () => {
  const state = useGameStore();
  const stats = computeStats(state);
  const [filter, setFilter] = useState<FilterSlot>('All');
  const [sort, setSort] = useState<SortOption>('grade');
  const [selected, setSelected] = useState<EquipmentItem | null>(null);
  const [showAutoSettings, setShowAutoSettings] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const maxInv = calcMaxInventory(state.inventoryExpansionLevel ?? 0, state.equippedArtifactIds.includes(4));

  const isEquipped = (item: EquipmentItem) =>
    Object.values(state.equipped).some(e => e?.id === item.id);

  const toggleSelectMode = () => {
    setSelectMode(v => !v);
    setSelectedIds(new Set());
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    const unequipped = filtered.filter(i => !isEquipped(i));
    setSelectedIds(new Set(unequipped.map(i => i.id)));
  };

  const handleBulkSell = () => {
    const ids = Array.from(selectedIds).filter(id => !isEquipped(state.inventory.find(i => i.id === id)!));
    state.bulkSellItems(ids);
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const handleBulkDisassemble = () => {
    const ids = Array.from(selectedIds).filter(id => !isEquipped(state.inventory.find(i => i.id === id)!));
    state.bulkDisassembleItems(ids);
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const filtered = useMemo(() => {
    const items = filter === 'All'
      ? state.inventory
      : state.inventory.filter(i => i.slot === filter);
    return [...items].sort((a, b) => {
      // ロック済みを先頭に
      if (a.isLocked !== b.isLocked) return a.isLocked ? -1 : 1;
      if (sort === 'stat') return itemStat(b) - itemStat(a);
      if (sort === 'refine') return b.refineLevel - a.refineLevel;
      // grade (default)
      const gA = GRADE_ORDER.indexOf(a.grade);
      const gB = GRADE_ORDER.indexOf(b.grade);
      if (gA !== gB) return gA - gB;
      return itemStat(b) - itemStat(a);
    });
  }, [state.inventory, filter, sort]);

  const handleEquip = () => {
    if (!selected) return;
    state.equipItem(selected);
    setSelected(null);
  };

  const handleSell = () => {
    if (!selected) return;
    state.sellItem(selected.id);
    setSelected(null);
  };

  const handleDisassemble = () => {
    if (!selected) return;
    state.disassembleItem(selected.id);
    setSelected(null);
  };

  const handleRefine = () => {
    if (!selected) return;
    state.refineItem(selected.id);
    const updated = state.inventory.find(i => i.id === selected.id);
    if (updated) setSelected(updated);
  };

  const handleReroll = () => {
    if (!selected) return;
    state.rerollPrefix(selected.id);
    const updated = state.inventory.find(i => i.id === selected.id);
    if (updated) setSelected(updated);
  };

  const handleLock = () => {
    if (!selected) return;
    state.lockItem(selected.id);
    const updated = state.inventory.find(i => i.id === selected.id);
    if (updated) setSelected(updated);
  };

  const handleBoostPrefix = () => {
    if (!selected) return;
    state.boostPrefix(selected.id);
    const updated = state.inventory.find(i => i.id === selected.id);
    if (updated) setSelected(updated);
  };

  const renderItem = ({ item }: { item: EquipmentItem }) => {
    const prefix = item.prefixId ? PREFIX_DATA.find(p => p.id === item.prefixId) : null;
    const equipped = isEquipped(item);
    const stat = itemStat(item);
    const isAcc = item.slot === 'Necklace' || item.slot === 'Ring';
    const statLabel = item.slot === 'Weapon' ? 'ATK' : isAcc && (item.baseHp ?? 0) > 0 ? 'HP' : 'DEF';
    const isChecked = selectedIds.has(item.id);

    return (
      <AnimatedItemRow>
        <TouchableOpacity
          style={[styles.row, isChecked && styles.rowSelected]}
          onPress={() => selectMode ? toggleSelectItem(item.id) : setSelected(item)}
          activeOpacity={0.7}
        >
          {selectMode && (
            <MaterialCommunityIcons
              name={isChecked ? 'checkbox-marked' : 'checkbox-blank-outline'}
              size={20}
              color={isChecked ? Colors.gold : Colors.textMuted}
              style={{ marginRight: 6 }}
            />
          )}
          {/* グレードバッジ */}
          <AnimatedGradeBadge grade={item.grade} />

          {/* メイン情報 */}
          <View style={styles.itemMain}>
            <View style={styles.itemTopRow}>
              <Text style={styles.slotLabel}>{SLOT_LABELS[item.slot]}</Text>
              {item.itemName && <Text style={styles.itemNameLabel} numberOfLines={1}>{item.itemName}</Text>}
              {item.refineLevel > 0 && (
                <Text style={styles.refineLabel}>+{item.refineLevel}</Text>
              )}
              {equipped && (
                <View style={styles.equippedBadge}>
                  <Text style={styles.equippedText}>装備中</Text>
                </View>
              )}
            </View>
            {prefix && (
              <Text style={styles.prefixName} numberOfLines={1}>{prefix.name}</Text>
            )}
          </View>

          {/* ロック / ステータス */}
          <View style={styles.statBlock}>
            {item.isLocked && (
              <MaterialCommunityIcons name="lock" size={12} color={Colors.gold} style={{ alignSelf: 'flex-end', marginBottom: 2 }} />
            )}
            <Text style={[styles.statValue, { color: item.slot === 'Weapon' ? '#1565C0' : Colors.potion }]}>
              {stat.toLocaleString()}
            </Text>
            <Text style={styles.statLabel}>{statLabel}</Text>
          </View>

        </TouchableOpacity>
      </AnimatedItemRow>
    );
  };

  return (
    <View style={styles.container}>
      {/* ヘッダー */}
      <View style={styles.header}>
        <Text style={styles.title}>倉庫</Text>
        <View style={styles.headerRight}>
          <Text style={styles.count}>{state.inventory.length} / {maxInv}</Text>
          <TouchableOpacity
            style={[styles.settingsBtn, selectMode && { borderColor: Colors.gold, backgroundColor: Colors.gold + '22' }]}
            onPress={toggleSelectMode}
          >
            <MaterialCommunityIcons name={selectMode ? 'close-box-outline' : 'checkbox-multiple-outline'} size={18} color={selectMode ? Colors.gold : Colors.textSecondary} />
            <Text style={[styles.settingsBtnText, selectMode && { color: Colors.gold }]}>
              {selectMode ? 'キャンセル' : '一括操作'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.settingsBtn} onPress={() => setShowAutoSettings(true)}>
            <MaterialCommunityIcons name="cog-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.settingsBtnText}>自動処理</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* 自動処理設定モーダル */}
      {showAutoSettings && (
        <Modal transparent animationType="slide" onRequestClose={() => setShowAutoSettings(false)}>
          <View style={styles.overlay}>
            <View style={styles.settingsSheet}>
              <View style={styles.settingsHeader}>
                <Text style={styles.settingsTitle}>自動処理設定</Text>
                <TouchableOpacity onPress={() => setShowAutoSettings(false)}>
                  <MaterialCommunityIcons name="close" size={20} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>
              <Text style={styles.settingsNote}>探索中に拾ったアイテムを自動で処理します。分解が売却より優先されます。</Text>

              {(['自動分解', '自動売却'] as const).map(mode => {
                const isDisassemble = mode === '自動分解';
                const current = isDisassemble ? state.autoDisassembleGrades : state.autoSellGrades;
                const setter = isDisassemble ? state.setAutoDisassembleGrades : state.setAutoSellGrades;
                return (
                  <View key={mode} style={styles.settingsSection}>
                    <Text style={styles.settingsSectionTitle}>{mode}</Text>
                    <View style={styles.gradeToggleRow}>
                      {ALL_GRADES.map(grade => {
                        const active = current.includes(grade);
                        return (
                          <TouchableOpacity
                            key={grade}
                            style={[styles.gradeToggle, active && { borderColor: GradeColors[grade], backgroundColor: GradeColors[grade] + '22' }]}
                            onPress={() => {
                              setter(active ? current.filter(g => g !== grade) : [...current, grade]);
                            }}
                          >
                            <Text style={[styles.gradeToggleText, { color: active ? GradeColors[grade] : Colors.textMuted }]}>
                              {grade}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </Modal>
      )}

      {/* フィルターチップ */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterBarContent}
      >
        {FILTER_CHIPS.map(chip => (
          <AnimatedChip
            key={chip.value}
            label={chip.label}
            active={filter === chip.value}
            onPress={() => setFilter(chip.value)}
            baseStyle={styles.chip}
            activeStyle={styles.chipActive}
            baseTextStyle={styles.chipText}
            activeTextStyle={styles.chipTextActive}
          />
        ))}
      </ScrollView>

      {/* ソート */}
      <View style={styles.sortBar}>
        {([['grade', 'グレード順'], ['stat', 'ステータス順'], ['refine', '精錬順']] as const).map(([key, label]) => (
          <AnimatedChip
            key={key}
            label={label}
            active={sort === key}
            onPress={() => setSort(key)}
            baseStyle={styles.sortChip}
            activeStyle={styles.sortChipActive}
            baseTextStyle={styles.sortChipText}
            activeTextStyle={styles.sortChipTextActive}
          />
        ))}
      </View>

      {selectMode && (
        <View style={styles.selectBar}>
          <TouchableOpacity onPress={selectAll} style={styles.selectAllBtn}>
            <Text style={styles.selectAllText}>全選択</Text>
          </TouchableOpacity>
          <Text style={styles.selectCount}>{selectedIds.size}件選択中</Text>
        </View>
      )}

      <FlatList
        data={filtered}
        keyExtractor={i => i.id}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {filter === 'All' ? '倉庫は空です。探索で装備を獲得しましょう。' : 'このカテゴリのアイテムがありません。'}
          </Text>
        }
      />

      {/* 一括操作バー */}
      {selectMode && selectedIds.size > 0 && (
        <BulkActionBar onDisassemble={handleBulkDisassemble} onSell={handleBulkSell} />
      )}

      {/* 装備詳細モーダル */}
      {selected && (
        <Modal transparent animationType="slide" onRequestClose={() => setSelected(null)}>
          <View style={styles.overlayDetail}>
            <View style={styles.sheet}>
              {/* シートヘッダー */}
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleRow}>
                  <Text style={[styles.sheetGrade, { color: GradeColors[selected.grade] }]}>
                    [{selected.grade}]
                  </Text>
                  <Text style={styles.sheetSlot}>{SLOT_LABELS[selected.slot]}</Text>
                  {selected.refineLevel > 0 && (
                    <Text style={styles.sheetRefine}>+{selected.refineLevel}</Text>
                  )}
                </View>
                <TouchableOpacity onPress={() => setSelected(null)}>
                  <MaterialCommunityIcons name="close" size={20} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {(() => {
                const prefix = selected.prefixId ? PREFIX_DATA.find(p => p.id === selected.prefixId) : null;
                const refineMult = calcRefineMultiplier(selected.refineLevel);
                let refineCost: number | null = null;
                if (selected.refineLevel < 10) {
                  let rc = calcRefineCost(selected.refineLevel);
                  rc = Math.round(rc * Math.max(0, 1 - 0.03 * (state.upgrades.alchemyLevel ?? 0)));
                  if (state.equippedArtifactIds.includes(2))  rc = Math.round(rc * 0.97);
                  if (state.equippedArtifactIds.includes(13)) rc = Math.round(rc * 0.98);
                  if (state.equippedArtifactIds.includes(24)) rc = Math.round(rc * 0.98);
                  if (state.equippedArtifactIds.includes(45)) rc = Math.round(rc * 0.95);
                  if (state.equippedArtifactIds.includes(48)) rc = Math.round(rc * 0.95);
                  if (state.equippedArtifactIds.includes(54)) rc = Math.round(rc * 0.90);
                  if (state.equippedArtifactIds.includes(91)) rc = Math.round(rc * 0.85);
                  refineCost = rc;
                }
                const rerollCost = calcRerollCost(selected.grade);
                const sellPrice = calcSellPrice(selected.dropFloor, selected.grade, selected.refineLevel, !!prefix);
                const dustAmount = DISASSEMBLE_DUST[selected.grade];

                // 装備中アイテムとの比較（指輪は弱い方と比較）
                let comparedEquipped: EquipmentItem | null = null;
                if (selected.slot === 'Ring') {
                  const r1 = state.equipped.Ring1;
                  const r2 = state.equipped.Ring2;
                  if (!r1 && !r2) comparedEquipped = null;
                  else if (!r1) comparedEquipped = r2;
                  else if (!r2) comparedEquipped = r1;
                  else comparedEquipped = itemStat(r1) <= itemStat(r2) ? r1 : r2;
                } else {
                  comparedEquipped = state.equipped[selected.slot as EquipSlotKey] ?? null;
                }
                const currentStat = comparedEquipped ? itemStat(comparedEquipped) : 0;
                const thisStat = itemStat(selected);
                const diff = thisStat - currentStat;

                return (
                  <>
                    {/* 二つ名 */}
                    {prefix && (
                      <View style={styles.prefixBox}>
                        <View style={styles.prefixTitleRow}>
                          <Text style={[styles.prefixGradeText, { color: GradeColors[prefix.grade] }]}>
                            [{prefix.grade}]
                          </Text>
                          <Text style={styles.prefixNameLarge}>{prefix.name}</Text>
                        </View>
                        <Text style={styles.prefixEffectText}>
                          {formatPrefixEffect(prefix.effect as any)}
                        </Text>
                      </View>
                    )}

                    {/* ステータス */}
                    <View style={styles.statsBox}>
                      <StatRow label="強化レベル" value={`+${selected.refineLevel}`} />
                      <View style={styles.statCompareRow}>
                        <Text style={styles.statCompareLabel}>
                          {selected.slot === 'Weapon' ? '攻撃力' : '防御力'}
                        </Text>
                        <View style={styles.statCompareRight}>
                          <Text style={[styles.statCompareValue, { color: selected.slot === 'Weapon' ? '#1565C0' : Colors.potion }]}>
                            {thisStat.toLocaleString()}
                          </Text>
                          {comparedEquipped && comparedEquipped.id !== selected.id && (
                            <Text style={[styles.statDiff, { color: diff > 0 ? Colors.potion : diff < 0 ? Colors.danger : Colors.textMuted }]}>
                              {diff > 0 ? `+${diff}` : `${diff}`}
                            </Text>
                          )}
                        </View>
                      </View>
                    </View>

                    {/* アクション */}
                    <View style={styles.actionsGrid}>
                      <TouchableOpacity style={[styles.actionBtn, styles.equipBtn]} onPress={handleEquip}>
                        <MaterialCommunityIcons name="shield-sword" size={15} color={Colors.accent} />
                        <Text style={[styles.actionText, { color: Colors.accent }]}>装備する</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.actionBtn, selected.isLocked
                          ? { borderColor: Colors.gold, backgroundColor: Colors.gold + '18' }
                          : {}]}
                        onPress={handleLock}
                      >
                        <MaterialCommunityIcons
                          name={selected.isLocked ? 'lock' : 'lock-open-outline'}
                          size={15}
                          color={selected.isLocked ? Colors.gold : Colors.textSecondary}
                        />
                        <Text style={[styles.actionText, { color: selected.isLocked ? Colors.gold : Colors.textSecondary }]}>
                          {selected.isLocked ? 'ロック中' : 'ロック'}
                        </Text>
                      </TouchableOpacity>

                      {refineCost !== null ? (
                        <TouchableOpacity
                          style={[styles.actionBtn, state.gold < refineCost && styles.disabled]}
                          onPress={handleRefine}
                          disabled={state.gold < refineCost}
                        >
                          <MaterialCommunityIcons name="anvil" size={15} color={Colors.gold} />
                          <Text style={[styles.actionText, { color: Colors.gold }]}>強化 {refineCost.toLocaleString()}G</Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={[styles.actionBtn, styles.disabled]}>
                          <MaterialCommunityIcons name="anvil" size={15} color={Colors.textMuted} />
                          <Text style={[styles.actionText, { color: Colors.textMuted }]}>強化上限</Text>
                        </View>
                      )}

                      <TouchableOpacity
                        style={[styles.actionBtn, state.magicDust < rerollCost && styles.disabled]}
                        onPress={handleReroll}
                        disabled={state.magicDust < rerollCost}
                      >
                        <MaterialCommunityIcons name="shimmer" size={15} color={Colors.magicDust} />
                        <Text style={[styles.actionText, { color: Colors.magicDust }]}>リロール {rerollCost}精霊粉</Text>
                      </TouchableOpacity>

                      {prefix && (() => {
                        const boostLv = selected.prefixBoostLevel ?? 0;
                        const boostCost = boostLv < PREFIX_BOOST_MAX ? PREFIX_BOOST_DUST_COST[selected.grade][boostLv] : null;
                        const canBoost = boostCost !== null && state.magicDust >= boostCost;
                        return (
                          <TouchableOpacity
                            style={[styles.actionBtn, (!canBoost || boostLv >= PREFIX_BOOST_MAX) && styles.disabled]}
                            onPress={handleBoostPrefix}
                            disabled={!canBoost || boostLv >= PREFIX_BOOST_MAX}
                          >
                            <MaterialCommunityIcons name="star-plus-outline" size={15} color={boostLv >= PREFIX_BOOST_MAX ? Colors.textMuted : Colors.magicDust} />
                            <Text style={[styles.actionText, { color: boostLv >= PREFIX_BOOST_MAX ? Colors.textMuted : Colors.magicDust }]}>
                              {boostLv >= PREFIX_BOOST_MAX ? `強化MAX (×${1 + 0.1 * boostLv})` : `二つ名強化 ${boostCost}精霊粉 (${boostLv}/3)`}
                            </Text>
                          </TouchableOpacity>
                        );
                      })()}

                      <TouchableOpacity style={styles.actionBtn} onPress={handleDisassemble}>
                        <MaterialCommunityIcons name="atom" size={15} color={Colors.magicDust} />
                        <Text style={[styles.actionText, { color: Colors.magicDust }]}>分解 +{dustAmount}精霊粉</Text>
                      </TouchableOpacity>

                      <TouchableOpacity style={styles.actionBtn} onPress={handleSell}>
                        <MaterialCommunityIcons name="database" size={15} color={Colors.gold} />
                        <Text style={[styles.actionText, { color: Colors.gold }]}>売却 {sellPrice.toLocaleString()}G</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                );
              })()}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { color: Colors.textPrimary, fontSize: FontSize.xl, fontWeight: 'bold' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  count: { color: Colors.textSecondary, fontSize: FontSize.sm },
  settingsBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 6, paddingHorizontal: Spacing.sm, paddingVertical: 4 },
  settingsBtnText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  settingsSheet: { backgroundColor: Colors.surfaceElevated, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: Spacing.lg, borderTopWidth: 1, borderColor: Colors.border, gap: Spacing.md },
  settingsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  settingsTitle: { color: Colors.textPrimary, fontSize: FontSize.lg, fontWeight: 'bold' },
  settingsNote: { color: Colors.textMuted, fontSize: FontSize.xs, lineHeight: 16 },
  settingsSection: { gap: Spacing.xs },
  settingsSectionTitle: { color: Colors.textSecondary, fontSize: FontSize.sm, fontWeight: '600' },
  gradeToggleRow: { flexDirection: 'row', gap: Spacing.xs, flexWrap: 'wrap' },
  gradeToggle: { paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: Colors.border },
  gradeToggleText: { fontSize: FontSize.xs, fontWeight: '700' },

  sortBar: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    gap: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
  },
  sortChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  sortChipActive: {
    borderColor: Colors.textSecondary,
    backgroundColor: Colors.surface,
  },
  sortChipText: { color: Colors.textMuted, fontSize: FontSize.xs },
  sortChipTextActive: { color: Colors.textPrimary, fontWeight: '600' },

  filterBar: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    maxHeight: 44,
  },
  filterBarContent: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.surface,
  },
  chipActive: {
    backgroundColor: Colors.accent + '15',
    borderColor: Colors.accent,
  },
  chipText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  chipTextActive: { color: Colors.accent, fontWeight: '600' },

  list: { paddingVertical: Spacing.xs },
  separator: { height: 1, backgroundColor: Colors.border, marginLeft: Spacing.lg },

  selectBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 6,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  selectAllBtn: { paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: Colors.textMuted },
  selectAllText: { color: Colors.textSecondary, fontSize: FontSize.xs },
  selectCount: { color: Colors.gold, fontSize: FontSize.xs, fontWeight: '600' },

  bulkBar: {
    flexDirection: 'row',
    padding: Spacing.md,
    gap: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  bulkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
  },
  bulkBtnText: { fontSize: FontSize.sm, fontWeight: '600' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  rowSelected: { backgroundColor: Colors.gold + '11' },

  gradeBadge: {
    width: 36,
    height: 36,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
  },
  gradeText: { fontSize: FontSize.xs, fontWeight: 'bold' },

  itemMain: { flex: 1, gap: 2 },
  itemTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slotLabel: { color: Colors.textSecondary, fontSize: FontSize.xs },
  itemNameLabel: { color: Colors.textPrimary, fontSize: FontSize.xs, fontWeight: '600', flex: 1 },
  refineLabel: { color: Colors.accent, fontSize: FontSize.xs, fontWeight: 'bold' },
  equippedBadge: {
    backgroundColor: Colors.potion + '18',
    borderWidth: 1,
    borderColor: Colors.potion,
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  equippedText: { color: Colors.potion, fontSize: 9, fontWeight: '600' },
  prefixName: { color: '#CE93D8', fontSize: FontSize.xs },

  statBlock: { alignItems: 'flex-end', gap: 1 },
  statValue: { fontSize: FontSize.md, fontWeight: '700' },
  statLabel: { color: Colors.textMuted, fontSize: 9 },

  empty: {
    color: Colors.textMuted,
    textAlign: 'center',
    margin: Spacing.xl,
    fontSize: FontSize.sm,
    lineHeight: 22,
  },

  // モーダル
  overlayDetail: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: Colors.surfaceElevated,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: Spacing.lg,
    borderTopWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },

  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sheetGrade: { fontSize: FontSize.lg, fontWeight: 'bold' },
  sheetSlot: { color: Colors.textPrimary, fontSize: FontSize.lg, fontWeight: '600' },
  sheetRefine: { color: Colors.accent, fontSize: FontSize.md, fontWeight: 'bold' },

  prefixBox: {
    backgroundColor: Colors.magicStone + '12',
    borderRadius: 8,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.magicStone + '55',
    gap: 4,
  },
  prefixTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  prefixGradeText: { fontSize: FontSize.xs, fontWeight: 'bold' },
  prefixNameLarge: { color: Colors.magicDust, fontSize: FontSize.md, fontWeight: '600' },
  prefixEffectText: { color: Colors.textSecondary, fontSize: FontSize.sm },

  statsBox: {
    backgroundColor: Colors.surface,
    borderRadius: 8,
    padding: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statCompareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  statCompareLabel: { color: Colors.textSecondary, fontSize: FontSize.sm },
  statCompareRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statCompareValue: { fontSize: FontSize.sm, fontWeight: '600' },
  statDiff: { fontSize: FontSize.sm, fontWeight: 'bold' },

  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
  },
  equipBtn: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + '15',
  },
  actionText: { fontSize: FontSize.xs, fontWeight: '500' },
  disabled: { opacity: 0.35 },
});
