import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useGameStore } from '../store/gameStore';
import { computeStats } from '../engine/stats';
import { Colors, FontSize, Spacing, GradeColors } from '../constants/theme';
import { calcCombatPower, calcRefineMultiplier } from '../constants/formulas';
import { EquipSlotKey, Grade } from '../types';
import { PREFIX_DATA } from '../constants/masterdata';
import { hasAnyBetterItem } from '../utils/bestLoadout';

const SLOT_ORDER: EquipSlotKey[] = ['Weapon', 'ChestArmor', 'LegArmor', 'Necklace', 'Ring1', 'Ring2'];
const SLOT_ICONS: Record<EquipSlotKey, string> = {
  Weapon: 'sword', ChestArmor: 'shield', LegArmor: 'shoe-formal',
  Necklace: 'necklace', Ring1: 'ring', Ring2: 'ring',
};
const SLOT_LABELS: Record<EquipSlotKey, string> = {
  Weapon: '武器', ChestArmor: '胸', LegArmor: '脚',
  Necklace: 'ネック', Ring1: '指輪①', Ring2: '指輪②',
};

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

const StatCell: React.FC<{ label: string; value: string; rawValue: number; color: string }> = ({ label, value, rawValue, color }) => {
  const bounceAnim = useBounceOnChange(rawValue);
  return (
    <View style={styles.statCell}>
      <Text style={styles.statLabel}>{label}</Text>
      <Animated.Text style={[styles.statValue, { color, transform: [{ scale: bounceAnim }] }]}>{value}</Animated.Text>
    </View>
  );
};

const EquipRowWrap: React.FC<{ delay: number; children: React.ReactNode }> = ({ delay, children }) => {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(-14)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 220, delay, useNativeDriver: true }),
      Animated.spring(translateX, { toValue: 0, delay, useNativeDriver: true, tension: 130, friction: 10 }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
};

// リソース値が変化したときのバウンスアニメーション
function useBounceOnChange(value: number): Animated.Value {
  const anim = useRef(new Animated.Value(1)).current;
  const prev = useRef(value);
  useEffect(() => {
    if (value !== prev.current) {
      prev.current = value;
      Animated.sequence([
        Animated.spring(anim, { toValue: 1.25, useNativeDriver: true, tension: 500, friction: 5 }),
        Animated.spring(anim, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }),
      ]).start();
    }
  }, [value]);
  return anim;
}

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const state = useGameStore();
  const stats = computeStats(state);
  const insets = useSafeAreaInsets();
  const combatPower = calcCombatPower(stats);

  useEffect(() => { state.loadGame(); }, []);

  // ─── アニメーション ──────────────────────────────────────

  // マウント：タイトル＋ステータスカードがフェードスライドイン
  const mountAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(mountAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, []);

  // 戦闘力バッジのグロー pulse
  const cpPulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(cpPulse, { toValue: 1, duration: 1500, useNativeDriver: false }),
        Animated.timing(cpPulse, { toValue: 0, duration: 1500, useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // タイトルシマー
  const shimmerX = useRef(new Animated.Value(-120)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerX, { toValue: 220, duration: 1800, useNativeDriver: true }),
        Animated.delay(2400),
        Animated.timing(shimmerX, { toValue: -120, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // 探索中バナーの pulse
  const bannerPulse = useRef(new Animated.Value(1)).current;
  const bannerLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    if (state.expedition?.isActive) {
      bannerLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(bannerPulse, { toValue: 0.65, duration: 650, useNativeDriver: true }),
          Animated.timing(bannerPulse, { toValue: 1,    duration: 650, useNativeDriver: true }),
        ])
      );
      bannerLoopRef.current.start();
    } else {
      bannerLoopRef.current?.stop();
      bannerPulse.setValue(1);
    }
    return () => { bannerLoopRef.current?.stop(); };
  }, [state.expedition?.isActive]);

  // リソース値バウンス
  const goldScale  = useBounceOnChange(state.gold);
  const stoneScale = useBounceOnChange(state.magicStones);
  const dustScale  = useBounceOnChange(state.magicDust);

  // ステータス・戦闘力バウンス
  const cpScale = useBounceOnChange(combatPower);

  // ポートレート：装備中の最高グレード色
  const GRADE_PRIORITY: Grade[] = ['SSS', 'SS', 'S', 'A', 'B', 'C', 'D', 'E'];
  const portraitGrade = GRADE_PRIORITY.find(g =>
    Object.values(state.equipped).some(item => item?.grade === g)
  ) ?? null;
  const portraitColor = portraitGrade ? GradeColors[portraitGrade] : Colors.textMuted;

  // 派生値
  const titleTranslateY = mountAnim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] });
  const statsTranslateY = mountAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  const cpBorderColor   = cpPulse.interpolate({ inputRange: [0, 1], outputRange: [Colors.accent + '80', Colors.accent + 'FF'] });
  const cpShadowOp      = cpPulse.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.55] });

  const hudData = [
    { icon: 'database',      value: state.gold.toLocaleString(), color: Colors.gold,       label: 'Gold',  scaleAnim: goldScale  },
    { icon: 'diamond-stone', value: String(state.magicStones),   color: Colors.magicStone, label: '宝石',  scaleAnim: stoneScale },
    { icon: 'shimmer',       value: String(state.magicDust),     color: Colors.magicDust,  label: '精霊粉', scaleAnim: dustScale  },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* ═══ タイトル ═══ */}
      <Animated.View style={[styles.titleBlock, { opacity: mountAnim, transform: [{ translateY: titleTranslateY }] }]}>
        <View style={styles.titleDecoRow}>
          <View style={styles.titleDecoLine} />
          <MaterialCommunityIcons name="fleur-de-lis" size={14} color={Colors.gold} />
          <View style={styles.titleDecoLine} />
        </View>
        <View style={styles.titleMainWrapper}>
          <Text style={styles.titleMain}>LOG DUNGEONS</Text>
          <Animated.View style={[styles.shimmerStrip, { transform: [{ translateX: shimmerX }] }]} pointerEvents="none" />
        </View>
        <Text style={styles.titleSub}>— ログ・ダンジョンズ —</Text>
        <View style={styles.titleDecoRow}>
          <View style={styles.titleDecoLine} />
          <MaterialCommunityIcons name="fleur-de-lis" size={14} color={Colors.gold} />
          <View style={styles.titleDecoLine} />
        </View>
      </Animated.View>

      {/* ═══ リソースバー ═══ */}
      <Animated.View style={[styles.hudBar, { opacity: mountAnim }]}>
        {hudData.map(r => (
          <View key={r.label} style={styles.hudCell}>
            <MaterialCommunityIcons name={r.icon as any} size={16} color={r.color} />
            <Animated.Text style={[styles.hudValue, { color: r.color, transform: [{ scale: r.scaleAnim }] }]}>
              {r.value}
            </Animated.Text>
            <Text style={styles.hudLabel}>{r.label}</Text>
          </View>
        ))}
      </Animated.View>

      {/* ═══ ステータス ═══ */}
      <Animated.View style={[styles.statusCard, { opacity: mountAnim, transform: [{ translateY: statsTranslateY }] }]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardHeaderLine} />
          <MaterialCommunityIcons name="shield-crown-outline" size={13} color={Colors.accent} />
          <Text style={styles.cardHeaderText}>ADVENTURER STATUS</Text>
          <MaterialCommunityIcons name="shield-crown-outline" size={13} color={Colors.accent} />
          <View style={styles.cardHeaderLine} />
        </View>

        {/* キャラクターポートレート + ステータス */}
        <View style={styles.charRow}>
          {/* ポートレートパネル */}
          <Animated.View style={[styles.portrait, { borderColor: cpBorderColor, shadowOpacity: cpShadowOp }]}>
            {/* 四隅デコレーション */}
            <View style={[styles.pCorner, { top: 4, left: 4, borderTopWidth: 1.5, borderLeftWidth: 1.5 }]} />
            <View style={[styles.pCorner, { top: 4, right: 4, borderTopWidth: 1.5, borderRightWidth: 1.5 }]} />
            <View style={[styles.pCorner, { bottom: 4, left: 4, borderBottomWidth: 1.5, borderLeftWidth: 1.5 }]} />
            <View style={[styles.pCorner, { bottom: 4, right: 4, borderBottomWidth: 1.5, borderRightWidth: 1.5 }]} />

            {/* クラスバッジ */}
            <View style={[styles.pClassBadge, { borderColor: portraitColor + '66' }]}>
              <Text style={[styles.pClassText, { color: portraitColor }]}>HERO</Text>
            </View>

            {/* キャラアイコン */}
            <View style={[styles.pIconRing, { borderColor: portraitColor + '44' }]}>
              <View style={[styles.pIconBg, { shadowColor: portraitColor }]}>
                <MaterialCommunityIcons name="shield-sword" size={28} color={portraitColor} />
              </View>
            </View>

            {/* 戦闘力 */}
            <View style={styles.pCpBlock}>
              <Text style={[styles.pCpLabel, { color: portraitColor }]}>戦闘力</Text>
              <Animated.Text style={[styles.pCpValue, { transform: [{ scale: cpScale }] }]}>
                {combatPower.toLocaleString()}
              </Animated.Text>
            </View>
          </Animated.View>

          {/* ステータスグリッド */}
          <View style={styles.statGrid}>
            {[
              { label: 'ATK', value: stats.atk.toLocaleString(),   rawValue: stats.atk,    color: '#A31515' },
              { label: 'DEF', value: stats.def.toLocaleString(),   rawValue: stats.def,    color: '#1565C0' },
              { label: 'HP',  value: stats.maxHp.toLocaleString(), rawValue: stats.maxHp,  color: Colors.potion },
              { label: 'SPD', value: stats.speed.toFixed(1),        rawValue: stats.speed,  color: '#B84400' },
            ].map(s => (
              <StatCell key={s.label} label={s.label} value={s.value} rawValue={s.rawValue} color={s.color} />
            ))}
          </View>
        </View>

        {/* 装備スロット */}
        <View style={styles.equipSection}>
          <View style={styles.cardHeader}>
            <View style={styles.cardHeaderLine} />
            <MaterialCommunityIcons name="sword" size={11} color={Colors.textMuted} />
            <Text style={styles.cardHeaderText}>EQUIPMENT</Text>
            {hasAnyBetterItem(state.inventory, state.equipped) && (
              <View style={styles.upgradeDot}>
                <MaterialCommunityIcons name="arrow-up-bold" size={8} color="#FFF" />
              </View>
            )}
            <MaterialCommunityIcons name="sword" size={11} color={Colors.textMuted} />
            <View style={styles.cardHeaderLine} />
          </View>

          {SLOT_ORDER.map((slot, slotIdx) => {
            const item = state.equipped[slot];
            const prefix = item?.prefixId ? PREFIX_DATA.find(p => p.id === item.prefixId) : null;
            const isAcc = slot === 'Necklace' || slot === 'Ring1' || slot === 'Ring2';
            const refineMult = item ? calcRefineMultiplier(item.refineLevel) : 1;
            const stat = item
              ? slot === 'Weapon'
                ? Math.round(item.baseAtk * refineMult)
                : isAcc && (item.baseHp ?? 0) > 0
                  ? Math.round((item.baseHp ?? 0) * refineMult)
                  : Math.round(item.baseDef * refineMult)
              : null;
            const statLabel = item
              ? slot === 'Weapon' ? 'ATK' : isAcc && (item.baseHp ?? 0) > 0 ? 'HP' : 'DEF'
              : '';

            return (
              <EquipRowWrap key={slot} delay={slotIdx * 55}>
                <View style={styles.equipRow}>
                  <MaterialCommunityIcons
                    name={SLOT_ICONS[slot] as any}
                    size={12}
                    color={item ? Colors.accent : Colors.textMuted}
                  />
                  <Text style={styles.equipSlotName}>{SLOT_LABELS[slot]}</Text>
                  {item ? (
                    <>
                      <Text style={[styles.equipGrade, { color: GradeColors[item.grade] }]}>[{item.grade}]</Text>
                      {item.itemName && <Text style={styles.equipItemName} numberOfLines={1}>{item.itemName}</Text>}
                      {prefix && <Text style={styles.equipPrefix} numberOfLines={1}>{prefix.name}</Text>}
                      <Text style={styles.equipStat}>{statLabel} {stat?.toLocaleString()}</Text>
                    </>
                  ) : (
                    <Text style={styles.equipEmpty}>未装備</Text>
                  )}
                </View>
              </EquipRowWrap>
            );
          })}
        </View>
      </Animated.View>

      {/* ═══ 探索中バナー ═══ */}
      {state.expedition?.isActive && (
        <AnimatedTouchable
          style={[styles.activeBanner, { opacity: bannerPulse }]}
          onPress={() => navigation.navigate('Exploration')}
          activeOpacity={0.75}
        >
          <View style={styles.activeBannerStripe} />
          <MaterialCommunityIcons name="sword-cross" size={20} color={Colors.danger} />
          <View style={styles.activeBannerInfo}>
            <Text style={styles.activeBannerTitle}>⚔ 探索中</Text>
            <Text style={styles.activeBannerSub}>F{state.expedition.currentFloor}  タップして再開</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.danger} />
        </AnimatedTouchable>
      )}

      {/* ═══ フッター ═══ */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.footerBtn}
          onPress={() => navigation.navigate('Settings')}
          activeOpacity={0.6}
        >
          <MaterialCommunityIcons name="cog-outline" size={12} color={Colors.textMuted} />
          <Text style={styles.footerBtnText}>設定</Text>
        </TouchableOpacity>
        <Text style={styles.footerDivider}>·</Text>
        <TouchableOpacity
          style={styles.footerBtn}
          onPress={() =>
            Alert.alert(
              'データ初期化',
              '全セーブデータを削除して初期状態に戻します。この操作は取り消せません。',
              [
                { text: 'キャンセル', style: 'cancel' },
                { text: '初期化する', style: 'destructive', onPress: () => state.resetGame() },
              ],
            )
          }
          activeOpacity={0.6}
        >
          <MaterialCommunityIcons name="delete-outline" size={12} color={Colors.textMuted} />
          <Text style={styles.footerBtnText}>データ初期化</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.lg, paddingBottom: 40 },

  titleBlock: { alignItems: 'center', marginBottom: Spacing.lg, marginTop: Spacing.sm, gap: 4 },
  titleDecoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
  titleDecoLine: { flex: 1, height: 1, backgroundColor: Colors.gold },
  titleMain: {
    color: Colors.accent,
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 5,
    textShadowColor: 'rgba(0,0,0,0.15)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  titleSub: { color: Colors.textMuted, fontSize: FontSize.xs, letterSpacing: 3 },
  titleMainWrapper: { position: 'relative', overflow: 'hidden' },
  shimmerStrip: {
    position: 'absolute',
    top: 0, bottom: 0,
    width: 60,
    backgroundColor: 'rgba(255,220,100,0.35)',
    transform: [{ skewX: '-20deg' }],
  },

  hudBar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  hudCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    gap: 2,
    borderRightWidth: 1,
    borderRightColor: Colors.borderLight,
  },
  hudValue: { fontSize: FontSize.sm, fontWeight: '800' },
  hudLabel: { color: Colors.textMuted, fontSize: 9 },

  statusCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  cardHeaderLine: { flex: 1, height: 1, backgroundColor: Colors.borderLight },
  cardHeaderText: { color: Colors.textMuted, fontSize: 9, fontWeight: '700', letterSpacing: 2 },

  charRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md },

  portrait: {
    width: 80,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 2,
    alignItems: 'center',
    gap: 6,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 10,
    elevation: 5,
    position: 'relative',
    overflow: 'hidden',
  },
  pCorner: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderColor: Colors.accent + '88',
  },
  pClassBadge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  pClassText: { fontSize: 7, fontWeight: '900', letterSpacing: 1.5 },
  pIconRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pIconBg: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 6,
    shadowOpacity: 0.6,
    elevation: 3,
  },
  pCpBlock: { alignItems: 'center', gap: 1 },
  pCpLabel: { fontSize: 7, fontWeight: '700', letterSpacing: 0.5 },
  pCpValue: { color: Colors.accent, fontSize: 13, fontWeight: '900', lineHeight: 15 },

  statGrid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statCell: {
    width: '45%',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  statLabel: { color: Colors.textMuted, fontSize: 9, letterSpacing: 1 },
  statValue: { fontSize: FontSize.md, fontWeight: '800', marginTop: 1 },

  equipSection: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, gap: 0 },
  equipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  equipSlotName: { color: Colors.textMuted, fontSize: 10, width: 36 },
  equipGrade: { fontSize: 10, fontWeight: '800' },
  equipItemName: { color: Colors.textPrimary, fontSize: 10, fontWeight: '600', marginLeft: 2 },
  equipPrefix: { color: Colors.magicStone, fontSize: 10, flex: 1 },
  equipStat: { color: Colors.textSecondary, fontSize: 10, fontWeight: '600', minWidth: 60, textAlign: 'right' },
  equipEmpty: { color: Colors.textMuted, fontSize: 10, flex: 1, fontStyle: 'italic' },

  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: '#FAE8E8',
    borderWidth: 1.5,
    borderColor: Colors.danger,
    borderRadius: 10,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    shadowColor: Colors.danger,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
  },
  activeBannerStripe: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
    backgroundColor: Colors.danger,
  },
  activeBannerInfo: { flex: 1, paddingLeft: 4 },
  activeBannerTitle: { color: Colors.danger, fontSize: FontSize.md, fontWeight: '900' },
  activeBannerSub: { color: Colors.accent, fontSize: FontSize.xs, marginTop: 2 },

  upgradeDot: {
    backgroundColor: Colors.potion,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 32,
    paddingBottom: 8,
    opacity: 0.45,
  },
  footerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8 },
  footerBtnText: { color: Colors.textMuted, fontSize: 10 },
  footerDivider: { color: Colors.textMuted, fontSize: 10 },
});
