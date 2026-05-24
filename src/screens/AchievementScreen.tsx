import React, { useRef, useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useGameStore } from '../store/gameStore';
import { ACHIEVEMENTS, AchievementStats } from '../constants/achievements';
import { computeStats } from '../engine/stats';
import { calcCombatPower } from '../constants/formulas';
import { Colors, FontSize, Spacing } from '../constants/theme';

// ── 行マウントアニメーション（左からスライドイン）────────────
const AnimatedAchRow: React.FC<{ index: number; children: React.ReactNode }> = ({ index, children }) => {
  const opacity   = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(-18)).current;
  useEffect(() => {
    const delay = Math.min(index, 16) * 28;
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 220, delay, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, delay, useNativeDriver: true, tension: 100, friction: 10 }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
};

// ── 受取可能アイコン：ゴールドでパルス点滅 ──────────────────
const PulsingClaimIcon: React.FC = () => {
  const glow  = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(glow,  { toValue: 1, duration: 520, useNativeDriver: false }),
          Animated.spring(scale, { toValue: 1.18, useNativeDriver: true, tension: 200, friction: 6 }),
        ]),
        Animated.parallel([
          Animated.timing(glow,  { toValue: 0, duration: 520, useNativeDriver: false }),
          Animated.spring(scale, { toValue: 1,   useNativeDriver: true, tension: 200, friction: 6 }),
        ]),
      ])
    ).start();
  }, []);
  const bg = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.gold + '22', Colors.gold + '66'],
  });
  return (
    <Animated.View style={[styles.iconBox, styles.iconBoxActive, { backgroundColor: bg, transform: [{ scale }] }]}>
      <MaterialCommunityIcons name="gift" size={16} color={Colors.gold} />
    </Animated.View>
  );
};

// ── 受取時バースト ────────────────────────────────────────
const ClaimBurst: React.FC = () => {
  const rings = [0, 1].map(() => ({
    scale:   useRef(new Animated.Value(0.2)).current,
    opacity: useRef(new Animated.Value(1)).current,
  }));
  useEffect(() => {
    rings.forEach(({ scale, opacity }, i) => {
      Animated.sequence([
        Animated.delay(i * 100),
        Animated.parallel([
          Animated.timing(scale,   { toValue: 2.8, duration: 550, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0,   duration: 550, useNativeDriver: true }),
        ]),
      ]).start();
    });
  }, []);
  return (
    <View style={claimBurstStyles.container} pointerEvents="none">
      {rings.map(({ scale, opacity }, i) => (
        <Animated.View key={i} style={[claimBurstStyles.ring, { transform: [{ scale }], opacity }]} />
      ))}
    </View>
  );
};
const claimBurstStyles = StyleSheet.create({
  container: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 60, alignItems: 'center', justifyContent: 'center', zIndex: 10 },
  ring: { position: 'absolute', width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: Colors.gold },
});

// ── 受取ボタン：プレスでバウンス + バースト ───────────────
const ClaimBtn: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const [burst, setBurst] = useState(false);
  const handlePress = () => {
    Animated.sequence([
      Animated.spring(scale, { toValue: 0.80, useNativeDriver: true, tension: 600, friction: 4 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }),
    ]).start();
    setBurst(true);
    setTimeout(() => setBurst(false), 700);
    onPress();
  };
  return (
    <View style={{ position: 'relative' }}>
      {burst && <ClaimBurst />}
      <Animated.View style={{ transform: [{ scale }] }}>
        <TouchableOpacity style={styles.claimBtn} onPress={handlePress}>
          <Text style={styles.claimBtnText}>受取</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

// ── ロック中アチーブメント：プログレスバー ────────────────
const AchievementProgressBar: React.FC<{ current: number; target: number }> = ({ current, target }) => {
  const ratio = Math.min(1, current / target);
  const pct = Math.round(ratio * 100);
  const barAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(barAnim, { toValue: ratio, duration: 600, delay: 80, useNativeDriver: false }).start();
  }, [ratio]);
  const barColor = ratio >= 0.75 ? Colors.potion : ratio >= 0.4 ? Colors.gold : Colors.textMuted;
  return (
    <View style={achProgressStyles.wrapper}>
      <View style={achProgressStyles.barBg}>
        <Animated.View style={[
          achProgressStyles.barFill,
          { width: barAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), backgroundColor: barColor },
        ]} />
      </View>
      <Text style={[achProgressStyles.pctText, { color: barColor }]}>
        {(current ?? 0).toLocaleString()} / {target.toLocaleString()}  {isNaN(pct) ? 0 : pct}%
      </Text>
    </View>
  );
};
const achProgressStyles = StyleSheet.create({
  wrapper: { gap: 3, marginTop: 3 },
  barBg: { height: 4, backgroundColor: Colors.surfaceElevated, borderRadius: 2, overflow: 'hidden', borderWidth: 1, borderColor: Colors.borderLight },
  barFill: { height: '100%', borderRadius: 2 },
  pctText: { fontSize: 9, fontWeight: '600' },
});

// ── メインコンポーネント ────────────────────────────────────
export const AchievementScreen: React.FC = () => {
  const state = useGameStore();
  const ls    = state.lifetimeStats;

  const achievementStats = {
    totalEnemiesDefeated:    ls.totalEnemiesDefeated,
    totalGoldEarned:         ls.totalGoldEarned,
    totalGachaPulls:         ls.totalGachaPulls,
    totalItemsFound:         ls.totalItemsFound,
    maxFloorReached:         ls.maxFloorReached,
    areasCleared:            ls.areasCleared,
    combatPower:             calcCombatPower(computeStats(state)),
    totalMagicStonesEarned:  ls.totalMagicStonesEarned,
  };

  const claimable = ACHIEVEMENTS.filter(
    a => !state.claimedAchievementIds.includes(a.id) && a.check(achievementStats)
  );
  const claimed = ACHIEVEMENTS.filter(a => state.claimedAchievementIds.includes(a.id));
  const locked  = ACHIEVEMENTS.filter(
    a => !state.claimedAchievementIds.includes(a.id) && !a.check(achievementStats)
  );

  const sections = [
    { title: `受取可能  ${claimable.length}件`, data: claimable, type: 'claimable' },
    { title: `受取済み  ${claimed.length}件`,   data: claimed,   type: 'claimed'   },
    { title: `未達成  ${locked.length}件`,       data: locked,    type: 'locked'    },
  ];

  return (
    <View style={styles.container}>
      <FlatList
        data={sections.flatMap(s => [
          { id: `header-${s.title}`, isHeader: true as const, title: s.title },
          ...s.data.map(a => ({ id: a.id, isHeader: false as const, achievement: a, type: s.type })),
        ])}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item, index }) => {
          if (item.isHeader) {
            return <Text style={styles.sectionHeader}>{item.title}</Text>;
          }
          const a = item.achievement!;
          const isClaimable = item.type === 'claimable';
          const isClaimed   = item.type === 'claimed';

          return (
            <AnimatedAchRow index={index}>
              <View style={[styles.row, isClaimed && styles.rowClaimed]}>
                {isClaimable ? (
                  <PulsingClaimIcon />
                ) : (
                  <View style={[styles.iconBox, isClaimed && styles.iconBoxClaimed]}>
                    <MaterialCommunityIcons
                      name={isClaimed ? 'check' : 'lock-outline'}
                      size={16}
                      color={isClaimed ? Colors.potion : Colors.textMuted}
                    />
                  </View>
                )}
                <View style={styles.info}>
                  <Text style={[styles.title, !isClaimable && !isClaimed && styles.titleLocked]}>
                    {a.title}
                  </Text>
                  <Text style={styles.desc}>{a.description}</Text>
                  {!isClaimable && !isClaimed && a.getProgress && (() => {
                    const p = a.getProgress(achievementStats);
                    return <AchievementProgressBar current={p.current} target={p.target} />;
                  })()}
                </View>
                <View style={styles.reward}>
                  <MaterialCommunityIcons name="diamond-stone" size={12} color={Colors.magicStone} />
                  <Text style={styles.rewardText}>+{a.stoneReward}</Text>
                </View>
                {isClaimable && <ClaimBtn onPress={() => state.claimAchievement(a.id)} />}
              </View>
            </AnimatedAchRow>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>アチーブメントなし</Text>}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  list: { padding: Spacing.sm, paddingBottom: Spacing.xl * 2 },
  sectionHeader: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    letterSpacing: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: 8,
    padding: Spacing.sm,
    marginVertical: 2,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  rowClaimed: { opacity: 0.5 },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  iconBoxActive:  { borderColor: Colors.gold },
  iconBoxClaimed: { borderColor: Colors.potion, backgroundColor: Colors.potion + '20' },
  info:       { flex: 1, gap: 2 },
  title:      { color: Colors.textPrimary,   fontSize: FontSize.sm, fontWeight: '600' },
  titleLocked:{ color: Colors.textMuted },
  desc:       { color: Colors.textSecondary, fontSize: FontSize.xs },
  reward:     { flexDirection: 'row', alignItems: 'center', gap: 3 },
  rewardText: { color: Colors.magicStone, fontSize: FontSize.xs, fontWeight: '600' },
  claimBtn: {
    backgroundColor: Colors.gold + '18',
    borderWidth: 1,
    borderColor: Colors.gold,
    borderRadius: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  claimBtnText: { color: Colors.gold, fontSize: FontSize.xs, fontWeight: '700' },
  empty: { color: Colors.textMuted, textAlign: 'center', marginTop: Spacing.xl },
});
