import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, FlatList, StyleSheet, TouchableOpacity, Animated,
} from 'react-native';
import { useGameStore } from '../store/gameStore';
import { GradeTag } from '../components/GradeTag';
import { ARTIFACT_DATA } from '../constants/masterdata';
import { MAX_ARTIFACT_STACKS, ARTIFACT_SLOT_COUNT, calcArtifactStackMult } from '../constants/formulas';
import { Colors, FontSize, Spacing, GradeColors } from '../constants/theme';

type FilterKey = 'all' | 'equipped' | 'owned' | 'unowned';

const FILTER_LABELS: { key: FilterKey; label: string }[] = [
  { key: 'all',      label: '全て' },
  { key: 'equipped', label: '装備中' },
  { key: 'owned',    label: '所持' },
  { key: 'unowned',  label: '未入手' },
];

function StackDots({ current, max }: { current: number; max: number }) {
  return (
    <View style={dotStyles.row}>
      {Array.from({ length: max }).map((_, i) => (
        <View
          key={i}
          style={[dotStyles.dot, i < current ? dotStyles.dotFilled : dotStyles.dotEmpty]}
        />
      ))}
    </View>
  );
}

const dotStyles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 3, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotFilled: { backgroundColor: Colors.magicStone },
  dotEmpty:  { backgroundColor: Colors.border },
});

// カード行：マウントスタッガー
const AnimatedArtifactRow: React.FC<{ index: number; children: React.ReactNode }> = ({ index, children }) => {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(-16)).current;
  useEffect(() => {
    const delay = Math.min(index, 12) * 35;
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 220, delay, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, delay, useNativeDriver: true, tension: 140, friction: 11 }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
};

// フィルタータブ：プレス時スケールバウンス
const AnimatedFilterTab: React.FC<{
  label: string;
  active: boolean;
  onPress: () => void;
}> = ({ label, active, onPress }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn  = () => Animated.spring(scale, { toValue: 0.88, useNativeDriver: true, tension: 400, friction: 6 }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }).start();
  return (
    <Animated.View style={[{ flex: 1 }, { transform: [{ scale }] }]}>
      <TouchableOpacity
        style={[styles.filterTab, active && styles.filterTabActive]}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        activeOpacity={1}
      >
        <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>{label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

// 装備ボタン：スケールバウンス付き
const ArtifactActionBtn: React.FC<{
  label: string;
  onPress: () => void;
  style: object;
  textStyle?: object;
  disabled?: boolean;
}> = ({ label, onPress, style, textStyle, disabled }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const handlePress = () => {
    if (disabled) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 0.88, useNativeDriver: true, tension: 500, friction: 5 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 7 }),
    ]).start();
    onPress();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity style={[style, disabled && styles.btnDisabled]} onPress={handlePress} activeOpacity={0.7}>
        <Text style={[styles.btnText, textStyle, disabled && styles.btnTextDisabled]}>{label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

// カード：装備状態変化時にフラッシュ
const ArtifactCardWrapper: React.FC<{ equipped: boolean; children: React.ReactNode }> = ({ equipped, children }) => {
  const flashAnim = useRef(new Animated.Value(0)).current;
  const prevEquipped = useRef(equipped);
  useEffect(() => {
    if (equipped !== prevEquipped.current) {
      prevEquipped.current = equipped;
      Animated.sequence([
        Animated.timing(flashAnim, { toValue: 1, duration: 100, useNativeDriver: false }),
        Animated.timing(flashAnim, { toValue: 0, duration: 500, useNativeDriver: false }),
      ]).start();
    }
  }, [equipped]);
  const bg = flashAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [equipped ? Colors.magicStone + '12' : Colors.surface, Colors.magicStone + '40'],
  });
  return (
    <Animated.View style={[styles.card, equipped && styles.cardEquipped, { backgroundColor: bg }]}>
      {children}
    </Animated.View>
  );
};

export const ArtifactScreen: React.FC = () => {
  const state = useGameStore();
  const equipArtifact   = useGameStore(s => s.equipArtifact);
  const unequipArtifact = useGameStore(s => s.unequipArtifact);

  const [filter, setFilter] = useState<FilterKey>('all');

  const stackMap = new Map(state.ownedArtifacts.map(a => [a.id, a.stacks]));
  const equippedSet = new Set(state.equippedArtifactIds);
  const equippedCount = state.equippedArtifactIds.length;

  const filtered = ARTIFACT_DATA.filter(a => {
    const owned = stackMap.has(a.id);
    const equipped = equippedSet.has(a.id);
    if (filter === 'equipped') return equipped;
    if (filter === 'owned')    return owned && !equipped;
    if (filter === 'unowned')  return !owned;
    return true;
  });

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>アーティファクト図鑑</Text>
        <View style={styles.slotBadge}>
          <Text style={styles.slotText}>装備スロット</Text>
          <Text style={[
            styles.slotCount,
            equippedCount >= ARTIFACT_SLOT_COUNT ? styles.slotFull : styles.slotAvail,
          ]}>
            {equippedCount} / {ARTIFACT_SLOT_COUNT}
          </Text>
        </View>
      </View>

      {/* Filter tabs */}
      <View style={styles.filterRow}>
        {FILTER_LABELS.map(({ key, label }) => (
          <AnimatedFilterTab
            key={key}
            label={label}
            active={filter === key}
            onPress={() => setFilter(key)}
          />
        ))}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={a => String(a.id)}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => {
          const stacks   = stackMap.get(item.id) ?? 0;
          const owned    = stacks > 0;
          const equipped = equippedSet.has(item.id);
          const canEquip = owned && !equipped && equippedCount < ARTIFACT_SLOT_COUNT;
          const maxed    = stacks >= MAX_ARTIFACT_STACKS;

          return (
            <AnimatedArtifactRow index={index}>
            <ArtifactCardWrapper equipped={equipped}>
              <View style={[!owned && styles.cardLocked]}>
              <View style={styles.cardHeader}>
                <GradeTag grade={item.grade} small />
                <Text style={[
                  styles.artifactName,
                  { color: owned ? GradeColors[item.grade] : Colors.textMuted },
                ]}>
                  {owned ? item.name : '???'}
                </Text>
                <Text style={styles.idText}>No.{String(item.id).padStart(3, '0')}</Text>
              </View>

              {owned && (
                <View style={styles.stackRow}>
                  <StackDots current={stacks} max={MAX_ARTIFACT_STACKS} />
                  <Text style={styles.stackLabel}>
                    {stacks}/{MAX_ARTIFACT_STACKS}{maxed ? ' (MAX)' : ''}
                  </Text>
                  {stacks > 1 && (
                    <View style={styles.multBadge}>
                      <Text style={styles.multText}>
                        ×{calcArtifactStackMult(stacks).toFixed(1)} 効果
                      </Text>
                    </View>
                  )}
                </View>
              )}

              <Text style={[styles.desc, !owned && styles.descLocked]} numberOfLines={owned ? undefined : 1}>
                {owned ? item.description : '未入手。ガチャで獲得できます。'}
              </Text>

              {owned && (
                <View style={styles.actionRow}>
                  {equipped ? (
                    <ArtifactActionBtn
                      label="装備解除"
                      onPress={() => unequipArtifact(item.id)}
                      style={[styles.btn, styles.btnUnequip]}
                    />
                  ) : (
                    <ArtifactActionBtn
                      label={equippedCount >= ARTIFACT_SLOT_COUNT ? 'スロット満杯' : '装備する'}
                      onPress={() => equipArtifact(item.id)}
                      style={[styles.btn, styles.btnEquip]}
                      disabled={!canEquip}
                    />
                  )}
                  {equipped && (
                    <View style={styles.equippedBadge}>
                      <Text style={styles.equippedBadgeText}>装備中</Text>
                    </View>
                  )}
                </View>
              )}
              </View>
            </ArtifactCardWrapper>
            </AnimatedArtifactRow>
          );
        }}
      />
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
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: { color: Colors.textPrimary, fontSize: FontSize.xl, fontWeight: 'bold' },
  slotBadge: { alignItems: 'flex-end' },
  slotText: { color: Colors.textMuted, fontSize: FontSize.xs },
  slotCount: { fontSize: FontSize.md, fontWeight: 'bold' },
  slotFull:  { color: Colors.danger },
  slotAvail: { color: Colors.magicStone },

  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  filterTab: {
    flex: 1,
    paddingVertical: Spacing.xs,
    borderRadius: 4,
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterTabActive: {
    backgroundColor: Colors.magicStone,
    borderColor: Colors.magicStone,
  },
  filterLabel: { color: Colors.textSecondary, fontSize: FontSize.xs, fontWeight: '600' },
  filterLabelActive: { color: '#FFF' },

  list: { padding: Spacing.sm },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: 6,
    padding: Spacing.sm,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardEquipped: {
    borderColor: Colors.magicStone,
    borderWidth: 1.5,
    backgroundColor: '#E8DDF5',
  },
  cardLocked: { opacity: 0.45 },

  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  artifactName: { fontSize: FontSize.sm, fontWeight: 'bold', flex: 1 },
  idText: { color: Colors.textMuted, fontSize: FontSize.xs },

  stackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  stackLabel: { color: Colors.textMuted, fontSize: FontSize.xs },
  multBadge: {
    backgroundColor: Colors.magicStone + '22',
    borderRadius: 3,
    borderWidth: 1,
    borderColor: Colors.magicStone + '66',
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 4,
  },
  multText: { color: Colors.magicStone, fontSize: FontSize.xs, fontWeight: '700' },

  desc: { color: Colors.textSecondary, fontSize: FontSize.xs, lineHeight: 17 },
  descLocked: { color: Colors.textMuted },

  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: Spacing.sm,
  },
  btn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
  },
  btnEquip: {
    backgroundColor: Colors.magicStone,
    borderColor: Colors.magicStone,
  },
  btnUnequip: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
  },
  btnDisabled: {
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    opacity: 0.5,
  },
  btnText: { color: '#FFF', fontSize: FontSize.xs, fontWeight: '600' },
  btnTextDisabled: { color: Colors.textMuted },

  equippedBadge: {
    backgroundColor: Colors.magicStone,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  equippedBadgeText: { color: '#FFF', fontSize: FontSize.xs, fontWeight: '600' },
});
