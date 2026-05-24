import React, { useRef, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet, Animated } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useGameStore } from '../store/gameStore';
import { AREAS } from '../constants/masterdata';
import { computeStats } from '../engine/stats';
import { calcCombatPower } from '../constants/formulas';
import { Colors, FontSize, Spacing } from '../constants/theme';

const AREA_ACCENTS = [
  '#66BB6A', '#AED581', '#26C6DA', '#29B6F6', '#7E57C2',
  '#EF5350', '#FF7043', '#FFA726', '#FFEE58', '#D4E157',
  '#26A69A', '#EC407A', '#AB47BC', '#5C6BC0', '#42A5F5',
  '#78909C', '#8D6E63', '#26C6DA', '#FF7043', '#CE93D8',
];

function areaAccent(id: number): string {
  return AREA_ACCENTS[(id - 1) % AREA_ACCENTS.length];
}

// 各エリアカードに個別の入場アニメーション
const AnimatedAreaRow: React.FC<{ index: number; children: React.ReactNode }> = ({ index, children }) => {
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(28)).current;
  useEffect(() => {
    const delay = Math.min(index, 7) * 55;
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 320, delay, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, delay, useNativeDriver: true, tension: 90, friction: 8 }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
      {children}
    </Animated.View>
  );
};

const AnimatedTouchable = Animated.createAnimatedComponent(TouchableOpacity);

// エリアカード：プレス時スケールバウンス
const PressScaleCard: React.FC<{
  onPress: () => void;
  children: React.ReactNode;
  style?: object;
}> = ({ onPress, children, style }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn  = () => Animated.spring(scale, { toValue: 0.97, useNativeDriver: true, tension: 400, friction: 6 }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }).start();
  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <TouchableOpacity onPress={onPress} onPressIn={onPressIn} onPressOut={onPressOut} activeOpacity={1}>
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};

// クイックカードのシマー
const QuickCardShimmer: React.FC<{ color: string; active: boolean }> = ({ color, active }) => {
  const shimmer = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 1200, useNativeDriver: false }),
        Animated.timing(shimmer, { toValue: 0, duration: 1200, useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);
  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.04, active ? 0.2 : 0.1] });
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 10, backgroundColor: color, opacity }]} />;
};

export const DungeonSelectScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const state = useGameStore();
  const myPower = calcCombatPower(computeStats(state));
  const { discoveredBossAreaIds, discoveredMonsterNames } = state;
  const listRef = useRef<FlatList>(null);

  // 前回プレイしたエリア（expedition に残っている）か、最前線エリア
  const lastAreaId = state.expedition?.areaId
    ?? (state.unlockedAreaIds.length > 0 ? Math.max(...state.unlockedAreaIds) : 1);

  // リストを前回エリアの位置まで自動スクロール
  useEffect(() => {
    const idx = AREAS.findIndex(a => a.id === lastAreaId);
    if (idx > 0) {
      const timer = setTimeout(() => {
        listRef.current?.scrollToIndex({ index: idx, animated: false, viewPosition: 0.3 });
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [lastAreaId]);

  const lastArea = AREAS.find(a => a.id === lastAreaId);
  const lastAreaAccent = lastArea ? areaAccent(lastArea.id) : Colors.accent;
  const lastAreaBossCleared = lastArea ? state.clearedBossFloors.includes(lastArea.id) : false;
  const isActive = state.expedition?.isActive ?? false;

  // クイックカード：アクティブ時パルス
  const quickPulse = useRef(new Animated.Value(1)).current;
  const quickLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(() => {
    if (isActive) {
      quickLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(quickPulse, { toValue: 0.7, duration: 600, useNativeDriver: true }),
          Animated.timing(quickPulse, { toValue: 1,   duration: 600, useNativeDriver: true }),
        ])
      );
      quickLoopRef.current.start();
    } else {
      quickLoopRef.current?.stop();
      quickPulse.setValue(1);
    }
    return () => { quickLoopRef.current?.stop(); };
  }, [isActive]);

  // ヘッダーマウントアニメーション
  const headerAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(headerAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, []);

  const handleSelect = (areaId: number) => {
    if (state.expedition?.isActive) {
      navigation.navigate('Exploration');
      return;
    }
    state.beginExpedition(areaId);
    navigation.navigate('Exploration');
  };

  return (
    <View style={styles.container}>
      {/* ヘッダー */}
      <Animated.View style={[styles.header, {
        opacity: headerAnim,
        transform: [{ translateY: headerAnim.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
      }]}>
        <View style={styles.headerDeco}>
          <View style={styles.headerDecoLine} />
          <MaterialCommunityIcons name="sword-cross" size={14} color={Colors.danger} />
          <View style={styles.headerDecoLine} />
        </View>
        <Text style={styles.title}>DUNGEON SELECT</Text>
        <Text style={styles.titleSub}>探索するエリアを選択</Text>
      </Animated.View>

      {/* 前回のダンジョン クイックアクセス */}
      {lastArea && (
        <AnimatedTouchable
          style={[styles.quickCard, { borderColor: lastAreaAccent + '77' }, isActive && { opacity: quickPulse }]}
          onPress={() => handleSelect(lastArea.id)}
          activeOpacity={0.8}
        >
          <QuickCardShimmer color={lastAreaAccent} active={isActive} />
          <View style={[styles.quickAccentBar, { backgroundColor: lastAreaAccent }]} />
          <View style={styles.quickBody}>
            <View style={styles.quickLeft}>
              <View style={styles.quickLabelRow}>
                <MaterialCommunityIcons
                  name={isActive ? 'progress-clock' : 'history'}
                  size={11}
                  color={isActive ? Colors.danger : Colors.textMuted}
                />
                <Text style={[styles.quickLabel, isActive && { color: Colors.danger }]}>
                  {isActive ? '探索中' : '前回のダンジョン'}
                </Text>
              </View>
              <Text style={[styles.quickAreaName, { color: lastAreaAccent }]}>{lastArea.name}</Text>
              <Text style={styles.quickTheme}>{lastArea.theme}</Text>
            </View>
            <View style={[styles.quickEnterBtn, { backgroundColor: lastAreaAccent + '22', borderColor: lastAreaAccent + '88' }]}>
              <MaterialCommunityIcons name="play-circle" size={18} color={lastAreaAccent} />
              <Text style={[styles.quickEnterText, { color: lastAreaAccent }]}>
                {isActive ? '続ける' : 'ENTER'}
              </Text>
            </View>
          </View>
        </AnimatedTouchable>
      )}

      <FlatList
        ref={listRef}
        data={AREAS}
        keyExtractor={a => String(a.id)}
        contentContainerStyle={styles.list}
        onScrollToIndexFailed={({ index }) => {
          // フォールバック: 大きめのオフセットで近似スクロール
          listRef.current?.scrollToOffset({ offset: index * 130, animated: false });
        }}
        renderItem={({ item: area, index }) => {
          const unlocked = state.unlockedAreaIds.includes(area.id);
          const bossCleared = state.clearedBossFloors.includes(area.id);
          const accent = areaAccent(area.id);
          const isLastArea = area.id === lastAreaId;

          if (!unlocked) {
            return (
              <AnimatedAreaRow index={index}>
              <View style={styles.lockedCard}>
                <View style={[styles.lockedLeft, { backgroundColor: Colors.textMuted + '33' }]}>
                  <Text style={styles.lockedAreaNum}>{String(area.id).padStart(2, '0')}</Text>
                </View>
                <View style={styles.lockedBody}>
                  <Text style={styles.lockedTitle}>??????</Text>
                  <View style={styles.lockRow}>
                    <MaterialCommunityIcons name="lock" size={11} color={Colors.textMuted} />
                    <Text style={styles.lockText}>前のエリアのボスを撃破して解放</Text>
                  </View>
                </View>
              </View>
              </AnimatedAreaRow>
            );
          }

          return (
            <AnimatedAreaRow index={index}>
            <PressScaleCard
              onPress={() => handleSelect(area.id)}
              style={[
                styles.areaCard,
                { borderColor: accent + '55' },
                isLastArea && styles.areaCardHighlight,
              ]}
            >
              {/* 上部アクセントライン */}
              <View style={[styles.accentBar, { backgroundColor: accent }]} />

              <View style={styles.cardBody}>
                {/* 左: エリアID + フロア */}
                <View style={[styles.areaIdBlock, { borderColor: accent + '66', backgroundColor: accent + '18' }]}>
                  <Text style={[styles.areaIdNum, { color: accent }]}>{String(area.id).padStart(2, '0')}</Text>
                </View>

                {/* 右: 情報 */}
                <View style={styles.areaInfo}>
                  <View style={styles.areaNameRow}>
                    <Text style={styles.areaName}>{area.name}</Text>
                    {bossCleared && (
                      <View style={[styles.clearedBadge, { borderColor: Colors.gold }]}>
                        <MaterialCommunityIcons name="check" size={10} color={Colors.gold} />
                        <Text style={styles.clearedText}>CLEAR</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.areaTheme}>{area.theme}</Text>

                  {/* ボス */}
                  {(() => {
                    const bossKnown = discoveredBossAreaIds.includes(area.id);
                    return (
                      <View style={styles.bossRow}>
                        <MaterialCommunityIcons name="skull-crossbones" size={11} color={bossKnown ? Colors.danger : Colors.textMuted} />
                        <Text style={[styles.bossName, !bossKnown && styles.unknown]} numberOfLines={1}>
                          {bossKnown ? area.bossName : '？？？'}
                        </Text>
                      </View>
                    );
                  })()}

                  {/* モンスタータグ */}
                  <View style={styles.monsterRow}>
                    {area.monsters.map((m: { name: string }) => {
                      const known = discoveredMonsterNames.includes(m.name);
                      return (
                        <View key={m.name} style={[styles.monsterTag, { borderColor: (known ? accent : Colors.textMuted) + '44' }]}>
                          <Text style={[styles.monsterTagText, { color: known ? accent + 'CC' : Colors.textMuted }]}>
                            {known ? m.name : '？？'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              </View>

              {/* 推奨戦闘力ゲージ */}
              {(() => {
                const ratio = myPower / area.recommendedPower;
                const clampedRatio = Math.min(1, ratio);
                const powerColor = ratio >= 1.0 ? Colors.potion : ratio >= 0.7 ? Colors.gold : Colors.danger;
                const statusLabel = ratio >= 1.0 ? '攻略可能' : ratio >= 0.7 ? '挑戦可' : '強敵';
                return (
                  <View style={[styles.powerSection, { borderTopColor: accent + '33' }]}>
                    <View style={styles.powerTopRow}>
                      <View style={styles.powerLabelGroup}>
                        <MaterialCommunityIcons name="sword-cross" size={10} color={powerColor} />
                        <Text style={[styles.powerLabel, { color: Colors.textMuted }]}>推奨</Text>
                        <Text style={[styles.powerLabel, { color: powerColor, fontWeight: '800' }]}>{area.recommendedPower.toLocaleString()}</Text>
                      </View>
                      <View style={[styles.powerStatusBadge, { borderColor: powerColor + '66', backgroundColor: powerColor + '15' }]}>
                        <Text style={[styles.powerStatusText, { color: powerColor }]}>{statusLabel}</Text>
                      </View>
                      <Text style={[styles.powerMy, { color: Colors.textSecondary }]}>現在 <Text style={{ color: powerColor, fontWeight: '800' }}>{myPower.toLocaleString()}</Text></Text>
                    </View>
                    <View style={styles.powerBarBg}>
                      <View style={[styles.powerBarFill, { width: `${clampedRatio * 100}%`, backgroundColor: powerColor }]} />
                    </View>
                  </View>
                );
              })()}

              {/* 進入ボタン */}
              <View style={[styles.enterBtn, { backgroundColor: accent + '22', borderTopColor: accent + '44' }]}>
                <Text style={[styles.enterBtnText, { color: accent }]}>ENTER  ›</Text>
              </View>
            </PressScaleCard>
            </AnimatedAreaRow>
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  header: {
    alignItems: 'center',
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerDeco: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4, width: '100%' },
  headerDecoLine: { flex: 1, height: 1, backgroundColor: Colors.danger + '55' },
  title: {
    color: Colors.textPrimary,
    fontSize: FontSize.xl,
    fontWeight: '900',
    letterSpacing: 4,
  },
  titleSub: { color: Colors.textMuted, fontSize: FontSize.xs, letterSpacing: 2, marginTop: 2 },

  // クイックアクセスカード
  quickCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: 2,
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  quickAccentBar: { height: 2, width: '100%' },
  quickBody: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  quickLeft: { flex: 1, gap: 2 },
  quickLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  quickLabel: { color: Colors.textMuted, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  quickAreaName: { fontSize: FontSize.lg, fontWeight: '800' },
  quickTheme: { color: Colors.textSecondary, fontSize: FontSize.xs, fontStyle: 'italic' },
  quickEnterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
  },
  quickEnterText: { fontSize: FontSize.sm, fontWeight: '800', letterSpacing: 1 },

  list: { padding: Spacing.md, gap: Spacing.sm },

  // ロックカード
  lockedCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    opacity: 0.45,
  },
  lockedLeft: {
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  lockedAreaNum: { color: Colors.textMuted, fontSize: FontSize.lg, fontWeight: '900' },
  lockedBody: { flex: 1, padding: Spacing.md, justifyContent: 'center', gap: 4 },
  lockedTitle: { color: Colors.textMuted, fontSize: FontSize.md, fontWeight: '700' },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  lockText: { color: Colors.textMuted, fontSize: FontSize.xs },

  // アンロック済みカード
  areaCard: {
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 3,
  },
  areaCardHighlight: {
    borderWidth: 1.5,
  },
  accentBar: { height: 3, width: '100%' },
  cardBody: { flexDirection: 'row', padding: Spacing.md, gap: Spacing.md },

  areaIdBlock: {
    width: 52,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    gap: 2,
  },
  areaIdNum: { fontSize: 22, fontWeight: '900', lineHeight: 24 },

  areaInfo: { flex: 1, gap: 4 },
  areaNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  areaName: { color: Colors.textPrimary, fontSize: FontSize.lg, fontWeight: '800', flex: 1 },
  clearedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  clearedText: { color: Colors.gold, fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  areaTheme: { color: Colors.textSecondary, fontSize: FontSize.xs, fontStyle: 'italic' },

  bossRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bossName: { color: Colors.danger, fontSize: FontSize.xs, fontWeight: '600', flex: 1 },
  unknown: { color: Colors.textMuted, letterSpacing: 2 },

  monsterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  monsterTag: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  monsterTagText: { fontSize: 9, fontWeight: '600' },

  powerSection: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderTopWidth: 1,
    gap: 5,
  },
  powerTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  powerLabelGroup: { flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 },
  powerLabel: { fontSize: 10, fontWeight: '700' },
  powerStatusBadge: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  powerStatusText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  powerMy: { fontSize: 10 },
  powerBarBg: {
    height: 5,
    backgroundColor: Colors.surface,
    borderRadius: 3,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  powerBarFill: { height: '100%', borderRadius: 2 },

  enterBtn: {
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderTopWidth: 1,
  },
  enterBtnText: { fontSize: FontSize.xs, fontWeight: '800', letterSpacing: 2 },
});
