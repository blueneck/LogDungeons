import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Animated } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useGameStore } from '../store/gameStore';
import { Colors, FontSize, Spacing } from '../constants/theme';
import { calcUpgradeCost, calcInventoryExpansionCost, INVENTORY_EXPANSION_MAX, INVENTORY_EXPANSION_SLOTS } from '../constants/formulas';

interface UpgradeCardProps {
  icon: string;
  iconColor: string;
  label: string;
  description: string;
  level: number;
  maxLevel: number;
  cost: number | null;
  canAfford: boolean;
  onUpgrade: () => void;
  mountDelay?: number;
}

const MaxBurst: React.FC<{ color: string }> = ({ color }) => {
  const rings = [0, 1, 2].map(() => ({
    scale: useRef(new Animated.Value(0.3)).current,
    opacity: useRef(new Animated.Value(1)).current,
  }));
  useEffect(() => {
    rings.forEach(({ scale, opacity }, i) => {
      Animated.sequence([
        Animated.delay(i * 80),
        Animated.parallel([
          Animated.timing(scale,   { toValue: 2.2, duration: 500, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0,   duration: 500, useNativeDriver: true }),
        ]),
      ]).start();
    });
  }, []);
  return (
    <View style={burstStyles.container} pointerEvents="none">
      {rings.map(({ scale, opacity }, i) => (
        <Animated.View key={i} style={[burstStyles.ring, { borderColor: color, transform: [{ scale }], opacity }]} />
      ))}
      <MaterialCommunityIcons name="check-circle" size={32} color={color} />
    </View>
  );
};
const burstStyles = StyleSheet.create({
  container: { position: 'absolute', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', width: 60, height: 60, right: 12, top: 12, zIndex: 10 },
  ring: { position: 'absolute', width: 48, height: 48, borderRadius: 24, borderWidth: 2 },
});

const UpgradeCard: React.FC<UpgradeCardProps> = ({
  icon, iconColor, label, description, level, maxLevel, cost, canAfford, onUpgrade, mountDelay = 0,
}) => {
  const isMax = level >= maxLevel;
  const [showBurst, setShowBurst] = useState(false);

  // ─── アニメーション ──────────────────────────────────────
  const prevLevel  = useRef(level);
  const flashAnim  = useRef(new Animated.Value(0)).current;
  const levelScale = useRef(new Animated.Value(1)).current;
  const barWidth   = useRef(new Animated.Value((level / maxLevel) * 100)).current;
  const btnScale   = useRef(new Animated.Value(1)).current;
  const mountOp    = useRef(new Animated.Value(0)).current;
  const mountSlide = useRef(new Animated.Value(22)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(mountOp,    { toValue: 1, duration: 280, delay: mountDelay, useNativeDriver: true }),
      Animated.spring(mountSlide, { toValue: 0, delay: mountDelay, useNativeDriver: true, tension: 90, friction: 9 }),
    ]).start();
  }, []);

  // レベルアップ時: カードフラッシュ + レベル数字バウンス + プログレスバースライド
  useEffect(() => {
    if (level > prevLevel.current) {
      if (level >= maxLevel) {
        setShowBurst(true);
        setTimeout(() => setShowBurst(false), 800);
      }
      prevLevel.current = level;

      // カードフラッシュ
      Animated.sequence([
        Animated.timing(flashAnim, { toValue: 1, duration: 120, useNativeDriver: false }),
        Animated.timing(flashAnim, { toValue: 0, duration: 400, useNativeDriver: false }),
      ]).start();

      // レベル数字バウンス
      Animated.sequence([
        Animated.spring(levelScale, { toValue: 1.45, useNativeDriver: true, tension: 500, friction: 5 }),
        Animated.spring(levelScale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }),
      ]).start();
    }

    // プログレスバー幅アニメーション
    Animated.spring(barWidth, {
      toValue: (level / maxLevel) * 100,
      useNativeDriver: false,
      tension: 80,
      friction: 8,
    }).start();
  }, [level]);

  const onPressIn  = () => Animated.spring(btnScale, { toValue: 0.93, useNativeDriver: true, tension: 400, friction: 6 }).start();
  const onPressOut = () => Animated.spring(btnScale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }).start();

  const flashBg     = flashAnim.interpolate({ inputRange: [0, 1], outputRange: [Colors.surface, iconColor + '22'] });
  const flashBorder = flashAnim.interpolate({ inputRange: [0, 1], outputRange: [Colors.border, iconColor] });

  return (
    <Animated.View style={[styles.card, { backgroundColor: flashBg, borderColor: flashBorder, opacity: mountOp, transform: [{ translateY: mountSlide }] }]}>
      {showBurst && <MaxBurst color={iconColor} />}
      <View style={styles.cardHeader}>
        <MaterialCommunityIcons name={icon as any} size={24} color={iconColor} />
        <View style={styles.cardInfo}>
          <Text style={styles.upgradeName}>{label}</Text>
          <Text style={styles.upgradeDesc}>{description}</Text>
        </View>
        <View style={styles.levelBadge}>
          <Animated.Text style={[styles.levelText, { transform: [{ scale: levelScale }] }]}>
            Lv {level}
          </Animated.Text>
          <Text style={styles.maxText}>/ {maxLevel}</Text>
        </View>
      </View>

      {/* プログレスバー（Animated.View で幅アニメーション） */}
      <View style={styles.progressBg}>
        <Animated.View
          style={[
            styles.progressFill,
            {
              width: barWidth.interpolate({
                inputRange: [0, 100],
                outputRange: ['0%', '100%'],
              }),
              backgroundColor: isMax ? Colors.potion : iconColor,
            },
          ]}
        />
      </View>

      <Animated.View style={{ transform: [{ scale: btnScale }] }}>
        <TouchableOpacity
          style={[styles.upgradeBtn, (!canAfford || isMax) && styles.disabled,
            !isMax && canAfford && { borderColor: iconColor, backgroundColor: iconColor + '18' }]}
          onPress={() => { onPressIn(); setTimeout(onPressOut, 100); onUpgrade(); }}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          disabled={!canAfford || isMax}
        >
          {isMax ? (
            <>
              <MaterialCommunityIcons name="check-circle" size={16} color={Colors.potion} />
              <Text style={[styles.upgradeBtnText, { color: Colors.potion }]}>MAX</Text>
            </>
          ) : (
            <>
              <MaterialCommunityIcons name="arrow-up-circle" size={16} color={canAfford ? iconColor : Colors.textMuted} />
              <Text style={[styles.upgradeBtnText, !canAfford && styles.disabledText, canAfford && { color: iconColor }]}>
                強化 {cost?.toLocaleString()} G
              </Text>
            </>
          )}
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
};

export const UpgradeScreen: React.FC = () => {
  const state = useGameStore();
  const { upgrades } = state;

  // ゴールド値バウンス
  const goldScale = useRef(new Animated.Value(1)).current;
  const prevGold  = useRef(state.gold);
  useEffect(() => {
    if (state.gold !== prevGold.current) {
      prevGold.current = state.gold;
      Animated.sequence([
        Animated.spring(goldScale, { toValue: 1.2, useNativeDriver: true, tension: 400, friction: 5 }),
        Animated.spring(goldScale, { toValue: 1,   useNativeDriver: true, tension: 300, friction: 8 }),
      ]).start();
    }
  }, [state.gold]);

  const strengthCost   = upgrades.strengthLevel < 100  ? calcUpgradeCost(upgrades.strengthLevel)   : null;
  const fortitudeCost  = upgrades.fortitudeLevel < 100 ? calcUpgradeCost(upgrades.fortitudeLevel)  : null;
  const bootsCost      = upgrades.explorationBootsLevel < 9  ? calcUpgradeCost(upgrades.explorationBootsLevel) : null;
  const critCost       = (upgrades.critLevel ?? 0) < 20  ? calcUpgradeCost(upgrades.critLevel ?? 0)  : null;
  const luckCost       = (upgrades.luckLevel ?? 0) < 20  ? calcUpgradeCost(upgrades.luckLevel ?? 0)  : null;
  const alchCost       = (upgrades.alchemyLevel ?? 0) < 10 ? calcUpgradeCost(upgrades.alchemyLevel ?? 0) : null;
  const magicCost      = (upgrades.magicAffinityLevel ?? 0) < 10 ? calcUpgradeCost(upgrades.magicAffinityLevel ?? 0) : null;
  const invExpLv       = state.inventoryExpansionLevel ?? 0;
  const invExpCost     = invExpLv < INVENTORY_EXPANSION_MAX ? calcInventoryExpansionCost(invExpLv) : null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>強化訓練所</Text>
        <View style={styles.goldRow}>
          <MaterialCommunityIcons name="database" size={14} color={Colors.gold} />
          <Animated.Text style={[styles.goldValue, { transform: [{ scale: goldScale }] }]}>
            {state.gold.toLocaleString()} G
          </Animated.Text>
        </View>
      </View>

      <Text style={styles.sectionLabel}>戦闘強化</Text>

      <UpgradeCard
        icon="arm-flex"
        iconColor="#EF5350"
        label="筋力強化"
        description={`総ATK +2% / レベル (現在 +${upgrades.strengthLevel * 2}%)`}
        level={upgrades.strengthLevel}
        maxLevel={100}
        cost={strengthCost}
        canAfford={strengthCost !== null && state.gold >= strengthCost}
        onUpgrade={state.upgradeStrength}
        mountDelay={0}
      />

      <UpgradeCard
        icon="shield-account"
        iconColor="#42A5F5"
        label="体力強化"
        description={`総DEF・HP +1.5% / レベル (現在 +${(upgrades.fortitudeLevel * 1.5).toFixed(1)}%)`}
        level={upgrades.fortitudeLevel}
        maxLevel={100}
        cost={fortitudeCost}
        canAfford={fortitudeCost !== null && state.gold >= fortitudeCost}
        onUpgrade={state.upgradeFortitude}
        mountDelay={60}
      />

      <UpgradeCard
        icon="bullseye-arrow"
        iconColor={Colors.gold}
        label="クリット研鑽"
        description={`クリット率 +0.5% / レベル (現在 +${((upgrades.critLevel ?? 0) * 0.5).toFixed(1)}%)`}
        level={upgrades.critLevel ?? 0}
        maxLevel={20}
        cost={critCost}
        canAfford={critCost !== null && state.gold >= critCost}
        onUpgrade={state.upgradeCrit}
        mountDelay={120}
      />

      <Text style={styles.sectionLabel}>探索強化</Text>

      <UpgradeCard
        icon="shoe-print"
        iconColor="#66BB6A"
        label="探索の靴"
        description={`探索速度 +100ms / レベル (現在 -${upgrades.explorationBootsLevel * 100}ms)`}
        level={upgrades.explorationBootsLevel}
        maxLevel={9}
        cost={bootsCost}
        canAfford={bootsCost !== null && state.gold >= bootsCost}
        onUpgrade={state.upgradeBoots}
        mountDelay={180}
      />

      <UpgradeCard
        icon="clover"
        iconColor="#AB47BC"
        label="幸運の女神"
        description={`高レアドロップ率 +1% / レベル (現在 +${upgrades.luckLevel ?? 0}%)`}
        level={upgrades.luckLevel ?? 0}
        maxLevel={20}
        cost={luckCost}
        canAfford={luckCost !== null && state.gold >= luckCost}
        onUpgrade={state.upgradeLuck}
        mountDelay={240}
      />

      <UpgradeCard
        icon="diamond-stone"
        iconColor="#29B6F6"
        label="魔力親和"
        description={`宝石ドロップ率 +5% / レベル (現在 +${(upgrades.magicAffinityLevel ?? 0) * 5}%)`}
        level={upgrades.magicAffinityLevel ?? 0}
        maxLevel={10}
        cost={magicCost}
        canAfford={magicCost !== null && state.gold >= magicCost}
        onUpgrade={state.upgradeMagicAffinity}
        mountDelay={300}
      />

      <Text style={styles.sectionLabel}>装備管理</Text>

      <UpgradeCard
        icon="beaker"
        iconColor={Colors.magicDust}
        label="錬金術師の才"
        description={`精錬コスト -3% / レベル (現在 -${((upgrades.alchemyLevel ?? 0) * 3).toFixed(0)}%)`}
        level={upgrades.alchemyLevel ?? 0}
        maxLevel={10}
        cost={alchCost}
        canAfford={alchCost !== null && state.gold >= alchCost}
        onUpgrade={state.upgradeAlchemy}
        mountDelay={360}
      />

      <UpgradeCard
        icon="bag-personal"
        iconColor="#78909C"
        label="倉庫拡張"
        description={`倉庫 +${INVENTORY_EXPANSION_SLOTS} 枠 / レベル (現在 +${invExpLv * INVENTORY_EXPANSION_SLOTS} 枠)`}
        level={invExpLv}
        maxLevel={INVENTORY_EXPANSION_MAX}
        cost={invExpCost}
        canAfford={invExpCost !== null && state.gold >= invExpCost}
        onUpgrade={state.buyInventoryExpansion}
        mountDelay={420}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md },
  sectionLabel: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: Spacing.sm,
    marginTop: Spacing.xs,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  title: { color: Colors.textPrimary, fontSize: FontSize.xl, fontWeight: 'bold' },
  goldRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  goldValue: { color: Colors.gold, fontSize: FontSize.sm, fontWeight: '600' },
  card: {
    borderRadius: 8,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm, marginBottom: Spacing.sm },
  cardInfo: { flex: 1 },
  upgradeName: { color: Colors.textPrimary, fontSize: FontSize.md, fontWeight: 'bold', marginBottom: 4 },
  upgradeDesc: { color: Colors.textSecondary, fontSize: FontSize.xs, lineHeight: 16 },
  levelBadge: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  levelText: { color: Colors.gold, fontSize: FontSize.lg, fontWeight: 'bold' },
  maxText: { color: Colors.textMuted, fontSize: FontSize.xs },
  progressBg: {
    height: 4,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: Spacing.sm,
  },
  progressFill: { height: '100%', borderRadius: 2 },
  upgradeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.gold + '18',
    borderWidth: 1,
    borderColor: Colors.gold,
    borderRadius: 6,
    padding: Spacing.sm,
  },
  upgradeBtnText: { color: Colors.gold, fontSize: FontSize.sm, fontWeight: '600' },
  disabled: { borderColor: Colors.border, backgroundColor: Colors.background },
  disabledText: { color: Colors.textMuted },
});
