import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, Animated, Easing,
  Dimensions, ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useGameStore } from '../store/gameStore';
import { Colors, FontSize, Spacing, GradeColors } from '../constants/theme';
import { ARTIFACT_DATA, PREFIX_DATA } from '../constants/masterdata';
import { MAX_ARTIFACT_STACKS } from '../constants/formulas';
import { EquipmentItem, EquipmentSlot, Grade } from '../types';

const { width: SW } = Dimensions.get('window');

type GachaMode = 'equipment' | 'artifact';
type Phase = 'idle' | 'drawing' | 'revealing';

const EQUIP_SLOT_TABS: { label: string; slot: EquipmentSlot; icon: string; color: string }[] = [
  { label: '武器',   slot: 'Weapon',     icon: 'sword',        color: Colors.danger },
  { label: '胸防具', slot: 'ChestArmor', icon: 'shield',       color: '#1565C0' },
  { label: '脚防具', slot: 'LegArmor',   icon: 'shoe-formal',  color: Colors.potion },
];

const SLOT_LABELS: Record<string, string> = {
  Weapon: '武器', ChestArmor: '胸防具', LegArmor: '脚防具',
  Necklace: 'ネック', Ring: '指輪',
};

const PARTICLE_COUNT = 14;

// ─── 召喚中アニメーション ──────────────────────────────────
const DrawingAnimation: React.FC<{ mode: GachaMode }> = ({ mode }) => {
  const spin        = useRef(new Animated.Value(0)).current;
  const spinFast    = useRef(new Animated.Value(0)).current;
  const spinReverse = useRef(new Animated.Value(0)).current;
  const pulse       = useRef(new Animated.Value(1)).current;
  const orbOpacity  = useRef(new Animated.Value(0)).current;
  const ringScale   = useRef(new Animated.Value(0.3)).current;
  const bgFlash     = useRef(new Animated.Value(0)).current;

  const flyAnims     = useMemo(() => Array.from({ length: PARTICLE_COUNT }, () => new Animated.Value(0)), []);
  const flyOpacities = useMemo(() => Array.from({ length: PARTICLE_COUNT }, () => new Animated.Value(0)), []);

  const accentColor = mode === 'equipment' ? Colors.gold : Colors.magicDust;
  const altColor    = mode === 'equipment' ? '#FF8C42' : '#B44FE8';

  useEffect(() => {
    Animated.parallel([
      Animated.timing(orbOpacity,  { toValue: 1, duration: 350, useNativeDriver: true }),
      Animated.spring(ringScale,   { toValue: 1, friction: 4, tension: 80, useNativeDriver: true }),
      Animated.loop(Animated.timing(spin,        { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.timing(spinFast,    { toValue: 1, duration:  650, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.timing(spinReverse, { toValue: 1, duration: 1800, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.sequence([
        Animated.timing(pulse,   { toValue: 1.22, duration: 450, easing: Easing.out(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse,   { toValue: 0.88, duration: 450, easing: Easing.in(Easing.sin),  useNativeDriver: true }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(bgFlash, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(bgFlash, { toValue: 0, duration: 600, useNativeDriver: true }),
      ])),
    ]).start();

    flyAnims.forEach((anim, i) => {
      const opacity = flyOpacities[i];
      const fire = () => {
        anim.setValue(0);
        opacity.setValue(0);
        Animated.sequence([
          Animated.delay(i * 90),
          Animated.parallel([
            Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
            Animated.timing(anim,    { toValue: 1, duration: 750, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          ]),
          Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }),
        ]).start(fire);
      };
      fire();
    });
  }, []);

  const rotate      = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const rotateFast  = spinFast.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const rotateRev   = spinReverse.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const bgOpacity   = bgFlash.interpolate({ inputRange: [0, 1], outputRange: [0.04, 0.16] });

  return (
    <Animated.View style={[drawStyles.container, { opacity: orbOpacity }]}>
      {/* 背景グロー */}
      <Animated.View style={[drawStyles.bgGlow, { backgroundColor: accentColor, opacity: bgOpacity }]} />

      {/* リング ×3 */}
      <Animated.View style={[drawStyles.outerRing,  { borderColor: accentColor + '55', transform: [{ rotate },      { scale: ringScale }] }]} />
      <Animated.View style={[drawStyles.midRing,    { borderColor: accentColor + 'BB', transform: [{ rotate: rotateRev }] }]} />
      <Animated.View style={[drawStyles.innerRing,  { borderColor: altColor    + 'CC', transform: [{ rotate: rotateFast }] }]} />

      {/* 飛散パーティクル */}
      {flyAnims.map((anim, i) => {
        const angle = (i / PARTICLE_COUNT) * 2 * Math.PI;
        const r = 105 + (i % 3) * 18;
        const tx = anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * r] });
        const ty = anim.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * r] });
        const sc = anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.4, 1.4, 0.4] });
        const col = i % 3 === 0 ? accentColor : i % 3 === 1 ? altColor : '#FFFFFF';
        return (
          <Animated.View key={i} style={[drawStyles.flyParticle, {
            backgroundColor: col,
            opacity: flyOpacities[i],
            transform: [{ translateX: tx }, { translateY: ty }, { scale: sc }],
          }]} />
        );
      })}

      {/* オーブ */}
      <Animated.View style={[drawStyles.orb, { backgroundColor: accentColor + '2A', borderColor: accentColor, borderWidth: 2.5, transform: [{ scale: pulse }] }]}>
        <MaterialCommunityIcons name={mode === 'equipment' ? 'sword' : 'star-shooting-outline'} size={42} color={accentColor} />
      </Animated.View>

      <Text style={[drawStyles.loadingText, { color: accentColor }]}>召喚中...</Text>
    </Animated.View>
  );
};

// ─── 結果カード ────────────────────────────────────────────
interface ResultCardProps {
  grade: Grade;
  title: string;
  subtitle: string;
  detail?: string;
  index: number;
  total: number;
}

const ResultCard: React.FC<ResultCardProps> = ({ grade, title, subtitle, detail, index, total }) => {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(30)).current;
  const scale      = useRef(new Animated.Value(0.7)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const flashScale = useRef(new Animated.Value(0)).current;
  const flashOpacity = useRef(new Animated.Value(0)).current;

  const isRare   = ['S', 'SS', 'SSS'].includes(grade);
  const isLegend = grade === 'SSS' || grade === 'SS';
  const gradeColor = GradeColors[grade];
  const compact  = total >= 5;

  useEffect(() => {
    const delay = index * (compact ? 80 : 120);
    Animated.sequence([
      Animated.delay(delay),
      Animated.parallel([
        Animated.timing(opacity,     { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.spring(translateY,  { toValue: 0, friction: 8, tension: 120, useNativeDriver: true }),
        Animated.spring(scale,       { toValue: 1, friction: 6, tension: 100, useNativeDriver: true }),
        Animated.timing(glowOpacity, { toValue: isLegend ? 0.20 : isRare ? 0.12 : 0.05, duration: 400, useNativeDriver: true }),
      ]),
    ]).start(() => {
      if (isRare) {
        Animated.sequence([
          Animated.parallel([
            Animated.timing(flashOpacity, { toValue: 0.55, duration: 120, useNativeDriver: true }),
            Animated.timing(flashScale,   { toValue: 1.6,  duration: 180, useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(flashOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
            Animated.timing(flashScale,   { toValue: 2.4, duration: 300, useNativeDriver: true }),
          ]),
        ]).start();
      }
    });
  }, []);

  return (
    <Animated.View style={[
      cardStyles.wrapper,
      compact && cardStyles.wrapperCompact,
      { opacity, transform: [{ translateY }, { scale }] },
      total === 1 && cardStyles.wrapperSingle,
    ]}>
      <Animated.View style={[cardStyles.glow, { backgroundColor: gradeColor, opacity: glowOpacity }]} />
      {isRare && (
        <Animated.View style={[cardStyles.flashRing, {
          borderColor: gradeColor,
          opacity: flashOpacity,
          transform: [{ scale: flashScale }],
        }]} />
      )}
      <View style={[cardStyles.card, compact && cardStyles.cardCompact, { borderColor: gradeColor }]}>
        <View style={[cardStyles.gradeBadge, { backgroundColor: gradeColor + '22', borderColor: gradeColor }]}>
          <Text style={[cardStyles.gradeText, { color: gradeColor }]}>{grade}</Text>
        </View>
        <Text style={[cardStyles.title, compact && cardStyles.titleCompact]} numberOfLines={1}>{title}</Text>
        <Text style={[cardStyles.subtitle, compact && cardStyles.subtitleCompact]}>{subtitle}</Text>
        {detail && !compact && <Text style={cardStyles.detail} numberOfLines={1}>{detail}</Text>}
        {isRare && (
          <View style={[cardStyles.rareBadge, { borderColor: gradeColor }]}>
            <MaterialCommunityIcons name="star" size={9} color={gradeColor} />
            <Text style={[cardStyles.rareBadgeText, { color: gradeColor }]}>
              {grade === 'SSS' ? 'LEGENDARY' : grade === 'SS' ? 'EPIC' : 'RARE'}
            </Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
};

// ─── 10連用リスト行 ───────────────────────────────────────
const TenPullRow: React.FC<{ item: ResultItem; index: number }> = ({ item, index }) => {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(-20)).current;
  const scale      = useRef(new Animated.Value(0.92)).current;
  const gradeColor = GradeColors[item.grade];
  const isRare = ['S', 'SS', 'SSS'].includes(item.grade);
  const isSSS  = item.grade === 'SSS';
  const isSS   = item.grade === 'SS';

  useEffect(() => {
    Animated.sequence([
      Animated.delay(index * 60),
      Animated.parallel([
        Animated.timing(opacity,     { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(translateX,  { toValue: 0, tension: 160, friction: 10, useNativeDriver: true }),
        Animated.spring(scale,       { toValue: 1, tension: 120, friction: 8, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  return (
    <Animated.View style={[
      tenRowStyles.row,
      isSSS && tenRowStyles.rowSSS,
      isSS  && tenRowStyles.rowSS,
      isRare && !isSSS && !isSS && tenRowStyles.rowS,
      { borderLeftColor: gradeColor, opacity, transform: [{ translateX }, { scale }] },
    ]}>
      <View style={[tenRowStyles.gradeBadge, { backgroundColor: gradeColor + '22', borderColor: gradeColor }]}>
        <Text style={[tenRowStyles.gradeText, { color: gradeColor }]}>{item.grade}</Text>
      </View>
      <View style={tenRowStyles.info}>
        <Text style={[tenRowStyles.title, isRare && { color: gradeColor }]} numberOfLines={1}>{item.title}</Text>
        <Text style={tenRowStyles.subtitle} numberOfLines={1}>{item.subtitle}</Text>
      </View>
      {item.detail && <Text style={tenRowStyles.detail} numberOfLines={1}>{item.detail}</Text>}
      {isRare && (
        <View style={[tenRowStyles.rareBadge, { borderColor: gradeColor }]}>
          <Text style={[tenRowStyles.rareBadgeText, { color: gradeColor }]}>
            {isSSS ? 'LEGENDARY' : isSS ? 'EPIC' : 'RARE'}
          </Text>
        </View>
      )}
    </Animated.View>
  );
};

const tenRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
    marginHorizontal: Spacing.sm,
    marginVertical: 2,
    borderRadius: 8,
    borderLeftWidth: 3,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rowS:   { backgroundColor: GradeColors['S']   + '08' },
  rowSS:  { backgroundColor: GradeColors['SS']  + '10', borderColor: GradeColors['SS']  + '44' },
  rowSSS: { backgroundColor: GradeColors['SSS'] + '14', borderColor: GradeColors['SSS'] + '66' },
  gradeBadge: {
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minWidth: 36,
    alignItems: 'center',
  },
  gradeText: { fontSize: 11, fontWeight: '900' },
  info: { flex: 1 },
  title: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: '700' },
  subtitle: { color: Colors.textSecondary, fontSize: 10, marginTop: 1 },
  detail: { color: Colors.magicDust, fontSize: 10, maxWidth: 90 },
  rareBadge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  rareBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
});

// ─── 結果画面 ─────────────────────────────────────────────
interface ResultItem {
  id: string;
  grade: Grade;
  title: string;
  subtitle: string;
  detail?: string;
}

interface ResultOverlayProps {
  items: ResultItem[];
  onClose: () => void;
}

const GRADE_RANK: Record<Grade, number> = { SSS: 7, SS: 6, S: 5, A: 4, B: 3, C: 2, D: 1, E: 0 };

const ResultOverlay: React.FC<ResultOverlayProps> = ({ items, onClose }) => {
  const bgOpacity  = useRef(new Animated.Value(0)).current;
  const btnOpacity = useRef(new Animated.Value(0)).current;
  const sssFlash   = useRef(new Animated.Value(0)).current;
  const insets = useSafeAreaInsets();
  const total = items.length;
  const isTenPull = total >= 5;

  // 10連はレアリティ昇順ソート（低レア→高レア順：最後にSSS/SSが来てドキドキ感）
  const sortedItems = isTenPull
    ? [...items].sort((a, b) => GRADE_RANK[a.grade] - GRADE_RANK[b.grade])
    : items;

  const bestGrade = items.reduce((best, item) => {
    return GRADE_RANK[item.grade] > GRADE_RANK[best] ? item.grade : best;
  }, 'E' as Grade);

  const cardDelay = isTenPull ? 60 : 120;

  useEffect(() => {
    Animated.timing(bgOpacity, { toValue: 1, duration: 350, useNativeDriver: true }).start();
    Animated.sequence([
      Animated.delay(total * cardDelay + 400),
      Animated.timing(btnOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
    if (bestGrade === 'SSS') {
      Animated.sequence([
        Animated.delay(total * cardDelay + 100),
        Animated.timing(sssFlash, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(sssFlash, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]).start();
    }
  }, []);

  return (
    <Animated.View style={[resultStyles.overlay, { opacity: bgOpacity, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }]}>
      {bestGrade === 'SSS' && (
        <Animated.View style={[resultStyles.sssFlashOverlay, { opacity: sssFlash }]} pointerEvents="none" />
      )}
      <View style={resultStyles.titleRow}>
        <View style={resultStyles.titleLine} />
        <Text style={[resultStyles.resultTitle, { color: GradeColors[bestGrade] }]}>
          {total === 1 ? '召喚結果' : `${total}回召喚結果`}
        </Text>
        <View style={resultStyles.titleLine} />
      </View>

      {isTenPull ? (
        // ── 10連：縦リスト（レアリティ降順・スクロール可能）
        <ScrollView
          style={resultStyles.scrollArea}
          contentContainerStyle={resultStyles.listContainer}
          showsVerticalScrollIndicator={false}
        >
          {sortedItems.map((item, i) => (
            <TenPullRow key={item.id} item={item} index={i} />
          ))}
        </ScrollView>
      ) : (
        // ── 1回：大きめカード表示
        <ScrollView
          style={resultStyles.scrollArea}
          contentContainerStyle={[
            resultStyles.cardsContainer,
            resultStyles.cardsContainerSingle,
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={false}
        >
          {sortedItems.map((item, i) => (
            <ResultCard
              key={item.id}
              grade={item.grade}
              title={item.title}
              subtitle={item.subtitle}
              detail={item.detail}
              index={i}
              total={total}
            />
          ))}
        </ScrollView>
      )}

      <Animated.View style={{ opacity: btnOpacity, paddingHorizontal: Spacing.xl }}>
        <TouchableOpacity style={resultStyles.closeBtn} onPress={onClose}>
          <MaterialCommunityIcons name="refresh" size={16} color={Colors.textSecondary} />
          <Text style={resultStyles.closeBtnText}>もう一度引く</Text>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
};

// ─── バナーカード ──────────────────────────────────────────
interface BannerCardProps {
  mode: GachaMode;
  selected: boolean;
  onPress: () => void;
  stonesOwned: number;
  artifactsOwned: number;
  artifactsTotal: number;
}

const BannerCard: React.FC<BannerCardProps> = ({ mode, selected, onPress, artifactsOwned, artifactsTotal }) => {
  const isEquip = mode === 'equipment';
  const accentColor = isEquip ? Colors.gold : Colors.magicDust;
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (selected) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(shimmer, { toValue: 1, duration: 1500, useNativeDriver: true }),
          Animated.timing(shimmer, { toValue: 0, duration: 1500, useNativeDriver: true }),
        ])
      ).start();
    }
  }, [selected]);

  const shimmerOpacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.06, 0.18] });

  return (
    <TouchableOpacity
      style={[
        bannerStyles.card,
        { borderColor: selected ? accentColor : Colors.border },
        selected && { backgroundColor: Colors.surfaceElevated },
      ]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      {selected && (
        <Animated.View style={[bannerStyles.selectedGlow, { backgroundColor: accentColor, opacity: shimmerOpacity }]} />
      )}
      <MaterialCommunityIcons
        name={isEquip ? 'bag-personal' : 'star-shooting-outline'}
        size={28}
        color={selected ? accentColor : Colors.textMuted}
      />
      <Text style={[bannerStyles.cardTitle, { color: selected ? accentColor : Colors.textSecondary }]}>
        {isEquip ? '装備召喚' : 'アーティファクト召喚'}
      </Text>
      <Text style={bannerStyles.cardSub}>
        {isEquip ? '60%で二つ名付き' : `${artifactsOwned}/${artifactsTotal}`}
      </Text>
    </TouchableOpacity>
  );
};

// ─── スロットタブ ──────────────────────────────────────────
const AnimatedSlotTab: React.FC<{
  tab: typeof EQUIP_SLOT_TABS[number];
  active: boolean;
  onPress: () => void;
}> = ({ tab, active, onPress }) => {
  const scale = useRef(new Animated.Value(1)).current;
  const onPressIn  = () => Animated.spring(scale, { toValue: 0.88, useNativeDriver: true, tension: 400, friction: 6 }).start();
  const onPressOut = () => Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }).start();
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        style={[styles.slotTab, active && { borderColor: tab.color, backgroundColor: tab.color + '18' }]}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        activeOpacity={1}
      >
        <MaterialCommunityIcons name={tab.icon as any} size={16} color={active ? tab.color : Colors.textMuted} />
        <Text style={[styles.slotTabText, { color: active ? tab.color : Colors.textMuted }]}>{tab.label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

// ─── メイン画面 ────────────────────────────────────────────
export const GachaScreen: React.FC = () => {
  const state = useGameStore();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<GachaMode>('equipment');
  const [equipSlot, setEquipSlot] = useState<EquipmentSlot>('Weapon');
  const [phase, setPhase] = useState<Phase>('idle');
  const [resultItems, setResultItems] = useState<ResultItem[]>([]);

  const cost1 = mode === 'equipment' ? 1 : 3;
  const cost10 = mode === 'equipment' ? 10 : 30;
  const buildEquipResults = (items: EquipmentItem[]): ResultItem[] =>
    items.map(item => {
      const prefix = item.prefixId ? PREFIX_DATA.find(p => p.id === item.prefixId) : null;
      const isAcc = item.slot === 'Necklace' || item.slot === 'Ring';
      const stat = item.slot === 'Weapon'
        ? `ATK ${item.baseAtk}`
        : isAcc && (item.baseHp ?? 0) > 0
          ? `HP +${item.baseHp}`
          : `DEF ${item.baseDef}`;
      return {
        id: item.id,
        grade: item.grade,
        title: item.itemName ?? SLOT_LABELS[item.slot],
        subtitle: `${SLOT_LABELS[item.slot]} / ${stat}`,
        detail: prefix?.name,
      };
    });

  const buildArtifactResults = (
    ids: number[],
    preStacks: Map<number, number>,
    postStacks: Map<number, number>,
  ): ResultItem[] => {
    const idCount = new Map<number, number>();
    return ids.map((id, idx) => {
      const a = ARTIFACT_DATA.find(x => x.id === id);
      if (!a) return { id: `${id}-${idx}`, grade: 'E' as Grade, title: '???', subtitle: '' };
      const prev = idCount.get(id) ?? 0;
      idCount.set(id, prev + 1);
      const wasOwned = preStacks.has(id);
      const newStacks = postStacks.get(id) ?? 1;
      const stackLabel = wasOwned ? `スタック +1 → ${newStacks}/${MAX_ARTIFACT_STACKS}` : '初入手！';
      return {
        id: `${id}-${idx}`,
        grade: a.grade,
        title: a.name,
        subtitle: stackLabel,
        detail: a.description,
      };
    });
  };

  const executePull = useCallback((count: 1 | 10) => {
    const cost = count === 1 ? cost1 : cost10;
    if (state.magicStones < cost) return;

    setPhase('drawing');

    const preStacks = new Map(state.ownedArtifacts.map(a => [a.id, a.stacks]));

    setTimeout(() => {
      let items: ResultItem[] = [];
      if (mode === 'equipment') {
        const pulled = state.pullEquipmentGacha(count, equipSlot);
        items = buildEquipResults(pulled);
      } else {
        const pulled = state.pullArtifactGacha(count);
        const postState = useGameStore.getState();
        const postStacks = new Map(postState.ownedArtifacts.map(a => [a.id, a.stacks]));
        items = buildArtifactResults(pulled, preStacks, postStacks);
      }
      setResultItems(items);
      setPhase('revealing');
    }, 1800);
  }, [mode, equipSlot, cost1, cost10, state]);

  const handleClose = () => {
    setPhase('idle');
    setResultItems([]);
  };

  const isEquip = mode === 'equipment';
  const accentColor = isEquip ? Colors.gold : Colors.magicDust;
  const currentTab = EQUIP_SLOT_TABS.find(t => t.slot === equipSlot);

  // 宝石数バウンス
  const stoneScale = useRef(new Animated.Value(1)).current;
  const prevStones = useRef(state.magicStones);
  useEffect(() => {
    if (state.magicStones !== prevStones.current) {
      prevStones.current = state.magicStones;
      Animated.sequence([
        Animated.spring(stoneScale, { toValue: 1.35, useNativeDriver: true, tension: 500, friction: 4 }),
        Animated.spring(stoneScale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }),
      ]).start();
    }
  }, [state.magicStones]);

  // 召喚ボタンのパルス（購入可能時）
  const btn1Pulse = useRef(new Animated.Value(1)).current;
  const btn10Pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (state.magicStones >= cost1 && phase === 'idle') {
      const loop = Animated.loop(Animated.sequence([
        Animated.timing(btn1Pulse, { toValue: 1.015, duration: 700, useNativeDriver: true }),
        Animated.timing(btn1Pulse, { toValue: 1,     duration: 700, useNativeDriver: true }),
      ]));
      loop.start();
      return () => loop.stop();
    } else {
      btn1Pulse.setValue(1);
    }
  }, [state.magicStones >= cost1, phase]);

  useEffect(() => {
    if (state.magicStones >= cost10 && phase === 'idle') {
      const loop = Animated.loop(Animated.sequence([
        Animated.timing(btn10Pulse, { toValue: 1.018, duration: 600, useNativeDriver: true }),
        Animated.timing(btn10Pulse, { toValue: 1,      duration: 600, useNativeDriver: true }),
      ]));
      loop.start();
      return () => loop.stop();
    } else {
      btn10Pulse.setValue(1);
    }
  }, [state.magicStones >= cost10, phase]);

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      {/* ─── 魔石カウント ─── */}
      <View style={styles.stoneBar}>
        <MaterialCommunityIcons name="diamond-stone" size={16} color={Colors.magicStone} />
        <Animated.Text style={[styles.stoneValue, { transform: [{ scale: stoneScale }] }]}>{state.magicStones}</Animated.Text>
        <Text style={styles.stoneLabel}>宝石所持</Text>
      </View>

      {/* ─── バナー選択 ─── */}
      <View style={styles.bannerRow}>
        {(['equipment', 'artifact'] as GachaMode[]).map(m => (
          <BannerCard
            key={m}
            mode={m}
            selected={mode === m}
            onPress={() => setMode(m)}
            stonesOwned={state.magicStones}
            artifactsOwned={state.ownedArtifacts.length}
            artifactsTotal={ARTIFACT_DATA.length}
          />
        ))}
      </View>

      {/* ─── 部位選択タブ（装備召喚のみ） ─── */}
      {isEquip && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.slotTabBar}
          contentContainerStyle={styles.slotTabBarContent}
        >
          {EQUIP_SLOT_TABS.map(tab => (
            <AnimatedSlotTab
              key={tab.slot}
              tab={tab}
              active={equipSlot === tab.slot}
              onPress={() => setEquipSlot(tab.slot)}
            />
          ))}
        </ScrollView>
      )}

      {/* ─── 詳細カード ─── */}
      <View style={[styles.detailCard, { borderColor: accentColor + '55' }]}>
        <View style={[styles.detailAccentBar, { backgroundColor: accentColor }]} />
        <View style={styles.detailBody}>
          <Text style={[styles.detailTitle, { color: accentColor }]}>
            {isEquip ? `装備召喚 — ${currentTab?.label}` : 'アーティファクト召喚'}
          </Text>
          <Text style={styles.detailDesc}>
            {isEquip
              ? `最高到達エリアに対応した【${currentTab?.label}】を召喚します。\n二つ名付き確率 60% / ガチャ専用二つ名あり`
              : `アーティファクトを召喚します。スタック上限${MAX_ARTIFACT_STACKS}枚。\n現在 ${state.ownedArtifacts.length} / ${ARTIFACT_DATA.length} 種類収集済み`}
          </Text>
          {!isEquip && (
            <View style={styles.artifactRateRow}>
              {[['D','35%'],['C','28%'],['B','18%'],['A','12%'],['S','5%'],['SS','1.5%'],['SSS','0.5%']].map(([g, r]) => (
                <View key={g} style={styles.artifactRatePill}>
                  <Text style={[styles.rateGrade, { color: GradeColors[g as Grade] }]}>{g}</Text>
                  <Text style={styles.artifactRatePct}>{r}</Text>
                </View>
              ))}
            </View>
          )}
          {isEquip && (
            <View style={styles.rateRow}>
              {(['E','D','C','B','A','S','SS','SSS'] as Grade[]).map(g => (
                <View key={g} style={styles.ratePill}>
                  <Text style={[styles.rateGrade, { color: GradeColors[g] }]}>{g}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>

      {/* ─── アーティファクト効果一覧（アーティファクト召喚モード） ─── */}
      {!isEquip && (
        <ScrollView
          style={styles.artifactListArea}
          contentContainerStyle={styles.artifactListContent}
          showsVerticalScrollIndicator={false}
        >
          {ARTIFACT_DATA.map(a => {
            const owned = state.ownedArtifacts.find(o => o.id === a.id);
            const stacks = owned?.stacks ?? 0;
            const isMaxStack = stacks >= MAX_ARTIFACT_STACKS;
            return (
              <View key={a.id} style={[styles.artifactListRow, isMaxStack && styles.artifactListRowMax]}>
                <View style={[styles.artifactGradeBadge, { borderColor: GradeColors[a.grade] + (isMaxStack ? '40' : 'CC'), backgroundColor: GradeColors[a.grade] + '18' }]}>
                  <Text style={[styles.artifactGradeText, { color: GradeColors[a.grade], opacity: isMaxStack ? 0.4 : 1 }]}>{a.grade}</Text>
                </View>
                <View style={styles.artifactListInfo}>
                  <Text style={[styles.artifactListName, isMaxStack && { opacity: 0.4 }]} numberOfLines={1}>{a.name}</Text>
                  <Text style={[styles.artifactListDesc, isMaxStack && { opacity: 0.35 }]} numberOfLines={2}>{a.description}</Text>
                </View>
                <Text style={[styles.artifactStackText, stacks > 0 && { color: GradeColors[a.grade] }]}>
                  {stacks}/{MAX_ARTIFACT_STACKS}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* ─── 召喚ボタン ─── */}
      <View style={styles.pullArea}>
        <Animated.View style={{ transform: [{ scale: btn1Pulse }] }}>
          <TouchableOpacity
            style={[
              styles.pullBtn,
              { borderColor: accentColor, backgroundColor: accentColor + '10' },
              state.magicStones < cost1 && styles.pullDisabled,
            ]}
            onPress={() => executePull(1)}
            disabled={state.magicStones < cost1 || phase !== 'idle'}
            activeOpacity={0.8}
          >
            <Text style={[styles.pullBtnCount, { color: accentColor }]}>1回召喚</Text>
            <View style={styles.pullCostRow}>
              <MaterialCommunityIcons name="diamond-stone" size={15} color={Colors.magicStone} />
              <Text style={styles.pullCostText}>{cost1}</Text>
            </View>
          </TouchableOpacity>
        </Animated.View>

        <Animated.View style={{ transform: [{ scale: btn10Pulse }] }}>
          <TouchableOpacity
            style={[
              styles.pullBtn,
              styles.pullBtn10,
              state.magicStones < cost10 && styles.pullDisabled,
            ]}
            onPress={() => executePull(10)}
            disabled={state.magicStones < cost10 || phase !== 'idle'}
            activeOpacity={0.8}
          >
            <Text style={[styles.pullBtnCount, { color: Colors.gold }]}>10回召喚</Text>
            <View style={styles.pullCostRow}>
              <MaterialCommunityIcons name="diamond-stone" size={15} color={Colors.magicStone} />
              <Text style={[styles.pullCostText, { color: Colors.gold }]}>{cost10}</Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      </View>

      {/* ─── 召喚中オーバーレイ ─── */}
      {phase === 'drawing' && (
        <View style={styles.overlay}>
          <DrawingAnimation mode={mode} />
        </View>
      )}

      {/* ─── 結果オーバーレイ ─── */}
      {phase === 'revealing' && resultItems.length > 0 && (
        <ResultOverlay items={resultItems} onClose={handleClose} />
      )}
    </View>
  );
};

// ─── スタイル ──────────────────────────────────────────────
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  stoneBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    backgroundColor: Colors.surfaceElevated,
  },
  stoneValue: { color: Colors.magicStone, fontSize: FontSize.lg, fontWeight: '800' },
  stoneLabel: { color: Colors.textMuted, fontSize: FontSize.xs },

  bannerRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },

  slotTabBar: { maxHeight: 48, marginBottom: Spacing.sm },
  slotTabBarContent: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    gap: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  slotTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  slotTabText: { fontSize: FontSize.xs, fontWeight: '600' },

  detailCard: {
    marginHorizontal: Spacing.md,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: Colors.surface,
    overflow: 'hidden',
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    shadowColor: '#8B4A00',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  detailAccentBar: { width: 4 },
  detailBody: { flex: 1, padding: Spacing.md, gap: 6 },
  detailTitle: { fontSize: FontSize.md, fontWeight: '700', letterSpacing: 0.5 },
  detailDesc: { color: Colors.textSecondary, fontSize: FontSize.xs, lineHeight: 18 },
  rateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  ratePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rateGrade: { fontSize: 10, fontWeight: '700' },

  artifactRateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  artifactRatePill: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
    backgroundColor: Colors.surfaceElevated, borderWidth: 1, borderColor: Colors.border,
  },
  artifactRatePct: { color: Colors.textMuted, fontSize: 9 },
  artifactListArea: { flex: 1, marginHorizontal: Spacing.md, marginBottom: Spacing.sm },
  artifactListContent: { gap: 3 },
  artifactListRow: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingVertical: 6, paddingHorizontal: Spacing.sm,
    backgroundColor: Colors.surface, borderRadius: 6,
    borderWidth: 1, borderColor: Colors.borderLight,
  },
  artifactListRowMax: { opacity: 0.5 },
  artifactGradeBadge: {
    width: 28, height: 28, borderRadius: 6, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  artifactGradeText: { fontSize: 9, fontWeight: '900' },
  artifactListInfo: { flex: 1, gap: 1 },
  artifactListName: { color: Colors.textPrimary, fontSize: FontSize.xs, fontWeight: '700' },
  artifactListDesc: { color: Colors.textSecondary, fontSize: 9, lineHeight: 13 },
  artifactStackText: { color: Colors.textMuted, fontSize: 10, fontWeight: '600', minWidth: 24, textAlign: 'right' },
  pullArea: { paddingHorizontal: Spacing.md, gap: Spacing.sm },
  pullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderWidth: 1.5,
  },
  pullBtn10: {
    backgroundColor: Colors.gold + '12',
    borderColor: Colors.gold,
  },
  pullBtnCount: { fontSize: FontSize.md, fontWeight: '700', letterSpacing: 1 },
  pullCostRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  pullCostText: { color: Colors.magicStone, fontSize: FontSize.md, fontWeight: '700' },
  pullDisabled: { opacity: 0.35 },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(244, 236, 218, 0.97)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
});

const bannerStyles = StyleSheet.create({
  card: {
    flex: 1,
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 5,
    overflow: 'hidden',
    minHeight: 100,
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    shadowColor: '#8B4A00',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  selectedGlow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 10,
  },
  cardTitle: { fontSize: FontSize.sm, fontWeight: '700' },
  cardSub: { color: Colors.textMuted, fontSize: FontSize.xs },
});

const drawStyles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 280,
    height: 280,
  },
  bgGlow: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  outerRing: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  midRing: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1.5,
  },
  innerRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 1,
    borderStyle: 'dotted',
  },
  orb: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flyParticle: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  loadingText: {
    position: 'absolute',
    bottom: -32,
    fontSize: FontSize.md,
    letterSpacing: 3,
    fontWeight: '700',
  },
});

const cardStyles = StyleSheet.create({
  wrapper: {
    width: '48%',
    margin: '1%',
    position: 'relative',
  },
  wrapperCompact: {
    width: '48%',
    margin: '1%',
  },
  wrapperSingle: {
    width: '70%',
    alignSelf: 'center',
    margin: 0,
  },
  glow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
    transform: [{ scale: 1.08 }],
  },
  flashRing: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    borderRadius: 12,
    borderWidth: 2,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 2,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 5,
    minHeight: 110,
    justifyContent: 'center',
    shadowColor: '#8B4A00',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  cardCompact: {
    minHeight: 78,
    padding: Spacing.xs,
    gap: 3,
    borderRadius: 8,
  },
  gradeBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  gradeText: { fontSize: FontSize.sm, fontWeight: '800' },
  title: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: '700', textAlign: 'center' },
  titleCompact: { fontSize: 11 },
  subtitle: { color: Colors.textSecondary, fontSize: FontSize.xs, textAlign: 'center' },
  subtitleCompact: { fontSize: 10 },
  detail: { color: Colors.magicDust, fontSize: FontSize.xs, textAlign: 'center' },
  rareBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginTop: 2,
  },
  rareBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
});

const resultStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.background,
    zIndex: 200,
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  titleLine: { flex: 1, height: 1, backgroundColor: Colors.border },
  resultTitle: {
    fontSize: FontSize.lg,
    fontWeight: '900',
    letterSpacing: 3,
  },
  scrollArea: { flex: 1, width: '100%' },
  cardsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    justifyContent: 'center',
  },
  cardsContainerSingle: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    width: SW,
  },
  listContainer: {
    paddingVertical: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
    backgroundColor: Colors.surface,
  },
  closeBtnText: { color: Colors.textSecondary, fontSize: FontSize.sm, fontWeight: '600' },
  sssFlashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: GradeColors['SSS'],
    zIndex: 300,
  },
});
