import React, { useEffect, useRef, useState, useMemo } from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet, ScrollView, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useGameStore } from '../store/gameStore';
import { computeStats } from '../engine/stats';
import { LogEntry, ExpeditionState, CombatState, Grade } from '../types';
import { Colors, FontSize, Spacing, GradeColors } from '../constants/theme';
import { AREAS, PREFIX_DATA } from '../constants/masterdata';
import { COMBAT_TURN_INTERVAL_MS, calcRefineMultiplier } from '../constants/formulas';
import { AREA_TYPE_LABELS, calcStepIntervalMs } from '../engine/exploration';
import { slotHasBetter, itemStatValue } from '../utils/bestLoadout';

// ─── 型 ─────────────────────────────────────────────
type EntryKind =
  | 'step' | 'system' | 'encounter' | 'boss'
  | 'treasure' | 'spring'
  | 'combat-player' | 'combat-player-crit' | 'combat-player-heal'
  | 'combat-enemy' | 'combat-result';

interface DisplayEntry {
  id: string;
  kind: EntryKind;
  text: string;
}

const SLOT_LABELS: Record<string, string> = {
  Weapon: '武器', ChestArmor: '胸防具', LegArmor: '脚防具',
  Necklace: 'ネック', Ring: '指輪',
};

// ─── エントリスタイル定義 ──────────────────────────────
const KIND_STYLE: Record<EntryKind, { accent: string; bg: string; icon: string; iconColor: string }> = {
  step:               { accent: Colors.border,       bg: 'transparent',          icon: 'chevron-right',        iconColor: Colors.textMuted },
  system:             { accent: Colors.borderLight,   bg: 'transparent',          icon: 'information-outline',  iconColor: Colors.textMuted },
  encounter:          { accent: Colors.danger,        bg: '#FAE8E8',              icon: 'sword-cross',          iconColor: Colors.danger },
  boss:               { accent: Colors.boss,          bg: '#FFF0E8',              icon: 'skull-crossbones',     iconColor: Colors.boss },
  treasure:           { accent: Colors.gold,          bg: '#FFF8E0',              icon: 'treasure-chest',       iconColor: Colors.gold },
  spring:             { accent: Colors.potion,        bg: '#E8F5EC',              icon: 'water',                iconColor: Colors.potion },
  'combat-player':      { accent: '#1565C0',          bg: '#EEF4FF',              icon: 'sword',                iconColor: '#1565C0' },
  'combat-player-crit': { accent: Colors.gold,        bg: '#FFF8E0',              icon: 'star-shooting-outline',iconColor: Colors.gold },
  'combat-player-heal': { accent: Colors.potion,      bg: '#E8F5EC',              icon: 'heart-plus',           iconColor: Colors.potion },
  'combat-enemy':       { accent: Colors.magicStone,  bg: '#F5EEF8',              icon: 'alert',                iconColor: Colors.magicStone },
  'combat-result':      { accent: Colors.border,      bg: Colors.surfaceElevated, icon: 'flag-checkered',       iconColor: Colors.textMuted },
};

function resolveKind(entry: LogEntry): EntryKind {
  switch (entry.type) {
    case 'step': return 'step';
    case 'system': return 'system';
    case 'encounter': return 'encounter';
    case 'boss': return 'boss';
    case 'treasure': return 'treasure';
    case 'spring': return 'spring';
    case 'combat': {
      if (entry.text.startsWith('▶')) {
        if (entry.text.includes('【会心】')) return 'combat-player-crit';
        if (entry.text.includes('回復') || entry.text.includes('復活') || entry.text.includes('ポーション')) return 'combat-player-heal';
        return 'combat-player';
      }
      if (entry.text.startsWith('◀')) return 'combat-enemy';
      return 'combat-result';
    }
    default: return 'system';
  }
}

function getTextColor(kind: EntryKind): string {
  switch (kind) {
    case 'combat-enemy': return Colors.magicStone;
    case 'combat-player-crit': return '#7A5A00';
    case 'combat-player-heal': return Colors.potion;
    case 'combat-player': return '#1565C0';
    case 'encounter': return Colors.danger;
    case 'boss': return Colors.boss;
    case 'treasure': return '#7A5A00';
    case 'spring': return Colors.potion;
    default: return Colors.textSecondary;
  }
}

// 宝箱ログのグレードを抽出
function parseTreasureGrade(text: string): Grade | null {
  const m = text.match(/\[([A-Z]+)\]/);
  if (!m) return null;
  const g = m[1];
  const valid: Grade[] = ['E','D','C','B','A','S','SS','SSS'];
  return valid.includes(g as Grade) ? (g as Grade) : null;
}

// ─── ログ行コンポーネント ───────────────────────────────
const COMBAT_KINDS: EntryKind[] = ['combat-player', 'combat-player-crit', 'combat-player-heal', 'combat-enemy', 'combat-result'];

const LogRow: React.FC<{ entry: DisplayEntry }> = React.memo(({ entry }) => {
  const s = KIND_STYLE[entry.kind];
  const isStep = entry.kind === 'step';
  const isSystem = entry.kind === 'system';
  const isCombat = COMBAT_KINDS.includes(entry.kind);

  if (isStep) {
    return (
      <View style={rowStyles.stepRow}>
        <View style={rowStyles.stepLine} />
        <MaterialCommunityIcons name="fleur-de-lis" size={10} color={Colors.border} />
        <Text style={rowStyles.stepText}>{entry.text}</Text>
        <MaterialCommunityIcons name="fleur-de-lis" size={10} color={Colors.border} />
        <View style={rowStyles.stepLine} />
      </View>
    );
  }

  if (isSystem) {
    return <Text style={rowStyles.systemText}>{entry.text}</Text>;
  }

  // ─ ボス遭遇：ドラマチック表示 ─
  if (entry.kind === 'boss') {
    return (
      <View style={rowStyles.bossEncounterCard}>
        <View style={rowStyles.bossEncounterInner}>
          <MaterialCommunityIcons name="skull-crossbones" size={22} color={Colors.boss} />
          <Text style={rowStyles.bossEncounterText}>{entry.text}</Text>
        </View>
      </View>
    );
  }

  // ─ クリット：大きく強調 ─
  if (entry.kind === 'combat-player-crit') {
    return (
      <View style={[rowStyles.critCard, rowStyles.cardIndent]}>
        <MaterialCommunityIcons name="star-shooting-outline" size={16} color={Colors.gold} />
        <Text style={rowStyles.critText}>{entry.text}</Text>
      </View>
    );
  }

  // ─ 宝箱：レアリティで差別化 ─
  if (entry.kind === 'treasure') {
    const grade = parseTreasureGrade(entry.text);
    if (grade === 'SSS') {
      return (
        <View style={rowStyles.sssCard}>
          <View style={rowStyles.sssHeader}>
            <Text style={rowStyles.sssStars}>★★★</Text>
            <Text style={[rowStyles.sssBadge, { color: GradeColors['SSS'] }]}>SSS</Text>
            <Text style={rowStyles.sssStars}>★★★</Text>
          </View>
          <View style={[rowStyles.card, { borderLeftColor: GradeColors['SSS'], backgroundColor: GradeColors['SSS'] + '18', marginHorizontal: 0, marginVertical: 0 }]}>
            <MaterialCommunityIcons name="treasure-chest" size={14} color={GradeColors['SSS']} style={rowStyles.icon} />
            <Text style={[rowStyles.cardText, { color: GradeColors['SSS'], fontWeight: '700' }]}>{entry.text}</Text>
          </View>
        </View>
      );
    }
    if (grade === 'SS') {
      return (
        <View style={[rowStyles.card, { borderLeftColor: GradeColors['SS'], backgroundColor: GradeColors['SS'] + '22', marginHorizontal: Spacing.sm }]}>
          <MaterialCommunityIcons name="treasure-chest" size={15} color={GradeColors['SS']} style={rowStyles.icon} />
          <Text style={[rowStyles.cardText, { color: GradeColors['SS'], fontWeight: '700', fontSize: 13 }]}>{entry.text}</Text>
        </View>
      );
    }
    if (grade === 'S') {
      return (
        <View style={[rowStyles.card, { borderLeftColor: GradeColors['S'], backgroundColor: GradeColors['S'] + '18', marginHorizontal: Spacing.sm }]}>
          <MaterialCommunityIcons name="treasure-chest" size={14} color={GradeColors['S']} style={rowStyles.icon} />
          <Text style={[rowStyles.cardText, { color: GradeColors['S'], fontWeight: '700' }]}>{entry.text}</Text>
        </View>
      );
    }
  }

  return (
    <View style={[
      rowStyles.card,
      { borderLeftColor: s.accent, backgroundColor: s.bg },
      isCombat && rowStyles.cardIndent,
    ]}>
      <MaterialCommunityIcons name={s.icon as any} size={13} color={s.iconColor} style={rowStyles.icon} />
      <Text style={[rowStyles.cardText, { color: getTextColor(entry.kind) }]}>
        {entry.text}
      </Text>
    </View>
  );
}, (prev, next) => prev.entry.id === next.entry.id);

// ─── フローティングテキスト ────────────────────────────
interface FloatItem { id: number; text: string; color: string; leftPct: number }

const FloatingTextItem: React.FC<{ item: FloatItem; onDone: () => void }> = ({ item, onDone }) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity    = useRef(new Animated.Value(1)).current;
  const scale      = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale,     { toValue: 1, useNativeDriver: true, tension: 400, friction: 5 }),
      Animated.timing(translateY,{ toValue: -52, duration: 900, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
    ]).start(onDone);
  }, []);
  return (
    <Animated.Text style={[
      floatStyles.text,
      { color: item.color, left: `${item.leftPct}%`, opacity, transform: [{ translateY }, { scale }] },
    ]}>
      {item.text}
    </Animated.Text>
  );
};

const floatStyles = StyleSheet.create({
  text: {
    position: 'absolute',
    bottom: 8,
    fontWeight: '900',
    fontSize: 15,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
    zIndex: 99,
  },
});

// ─── 戦闘中パネル ─────────────────────────────────────
const CombatPanel: React.FC<{ combat: CombatState; maxHp: number }> = ({ combat, maxHp }) => {
  const enemyPct = Math.max(0, combat.enemyHpCurrent / combat.enemyHpMax);
  const playerPct = Math.max(0, combat.playerHpCurrent / maxHp);
  const isBoss = combat.isBoss;
  const accentColor = isBoss ? Colors.boss : Colors.danger;
  const playerBarColor = playerPct > 0.5 ? Colors.potion : playerPct > 0.25 ? Colors.boss : Colors.danger;

  const enemyBarAnim  = useRef(new Animated.Value(enemyPct)).current;
  const playerBarAnim = useRef(new Animated.Value(playerPct)).current;
  const shakeAnim     = useRef(new Animated.Value(0)).current;
  const prevPlayerHp  = useRef(combat.playerHpCurrent);

  // 敵登場アニメーション
  const enemyFade  = useRef(new Animated.Value(1)).current;
  const enemySlide = useRef(new Animated.Value(0)).current;
  const prevEnemyName = useRef(combat.enemyName);
  useEffect(() => {
    if (combat.enemyName !== prevEnemyName.current) {
      prevEnemyName.current = combat.enemyName;
      enemyFade.setValue(0);
      enemySlide.setValue(18);
      Animated.parallel([
        Animated.timing(enemyFade,  { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.spring(enemySlide, { toValue: 0, useNativeDriver: true, tension: 180, friction: 10 }),
      ]).start();
    }
  }, [combat.enemyName]);

  // フローティングダメージ
  const [floatItems, setFloatItems] = useState<FloatItem[]>([]);
  const nextFloatId = useRef(0);
  const prevLogLen  = useRef(combat.combatLog.length);
  useEffect(() => {
    const newEntries = combat.combatLog.slice(prevLogLen.current);
    prevLogLen.current = combat.combatLog.length;
    newEntries.forEach(entry => {
      let text = '';
      let color = '#FFF';
      if (entry.actor === 'player' && entry.damage) {
        text  = entry.isCrit ? `⚡${entry.damage}` : `${entry.damage}`;
        color = entry.isCrit ? Colors.gold : '#90CAF9';
      } else if (entry.actor === 'enemy' && entry.damage) {
        text  = `-${entry.damage}`;
        color = Colors.danger;
      } else if (entry.heal) {
        text  = `+${entry.heal}`;
        color = Colors.potion;
      }
      if (!text) return;
      const id = nextFloatId.current++;
      const leftPct = 15 + Math.random() * 55;
      setFloatItems(prev => [...prev, { id, text, color, leftPct }]);
    });
  }, [combat.combatLog.length]);

  useEffect(() => {
    Animated.spring(enemyBarAnim, { toValue: enemyPct, useNativeDriver: false, tension: 80, friction: 10 }).start();
  }, [enemyPct]);

  useEffect(() => {
    if (combat.playerHpCurrent < prevPlayerHp.current) {
      Animated.sequence([
        Animated.timing(shakeAnim, { toValue:  6, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue: -6, duration: 50, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue:  4, duration: 40, useNativeDriver: true }),
        Animated.timing(shakeAnim, { toValue:  0, duration: 40, useNativeDriver: true }),
      ]).start();
    }
    prevPlayerHp.current = combat.playerHpCurrent;
    Animated.spring(playerBarAnim, { toValue: playerPct, useNativeDriver: false, tension: 80, friction: 10 }).start();
  }, [combat.playerHpCurrent]);

  const enemyBarWidth  = enemyBarAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const playerBarWidth = playerBarAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Animated.View style={[cpStyles.panel, { borderColor: accentColor + '55', borderTopColor: accentColor, transform: [{ translateX: shakeAnim }] }]}>
      {/* フローティングダメージ数字 */}
      <View style={cpStyles.floatContainer} pointerEvents="none">
        {floatItems.map(fi => (
          <FloatingTextItem
            key={fi.id}
            item={fi}
            onDone={() => setFloatItems(prev => prev.filter(x => x.id !== fi.id))}
          />
        ))}
      </View>

      {/* 敵 */}
      <Animated.View style={[cpStyles.row, { opacity: enemyFade, transform: [{ translateX: enemySlide }] }]}>
        <MaterialCommunityIcons
          name={isBoss ? 'skull-crossbones' : 'ghost-outline'}
          size={13}
          color={accentColor}
        />
        <Text style={[cpStyles.label, { color: accentColor }]} numberOfLines={1}>
          {combat.enemyName}
        </Text>
        {isBoss && <View style={cpStyles.bossBadge}><Text style={cpStyles.bossBadgeText}>BOSS</Text></View>}
        <Text style={cpStyles.hpFrac}>
          {combat.enemyHpCurrent.toLocaleString()} / {combat.enemyHpMax.toLocaleString()}
        </Text>
      </Animated.View>
      <View style={cpStyles.barBg}>
        <Animated.View style={[cpStyles.barFill, { width: enemyBarWidth, backgroundColor: accentColor }]} />
      </View>

      {/* 自分 */}
      <View style={cpStyles.row}>
        <MaterialCommunityIcons name="heart" size={13} color={playerBarColor} />
        <Text style={[cpStyles.label, { color: playerBarColor }]}>あなた</Text>
        <Text style={[cpStyles.hpFrac, { color: playerBarColor }]}>
          {combat.playerHpCurrent.toLocaleString()} / {maxHp.toLocaleString()}
        </Text>
      </View>
      <View style={cpStyles.barBg}>
        <Animated.View style={[cpStyles.barFill, { width: playerBarWidth, backgroundColor: playerBarColor }]} />
      </View>
    </Animated.View>
  );
};

// ─── リザルトオーバーレイ ──────────────────────────────
interface ResultOverlayProps {
  exp: ExpeditionState;
  areaName: string;
  onClose: () => void;
  onShowLog: () => void;
  onReExplore: () => void;
  insets: { top: number; bottom: number };
  autoRepeat: boolean;
  onToggleAutoRepeat: () => void;
  countdown: number;
}

const ResultOverlay: React.FC<ResultOverlayProps> = ({ exp, areaName, onClose, onShowLog, onReExplore, insets, autoRepeat, onToggleAutoRepeat, countdown }) => {
  const { equipped } = useGameStore();
  const isClear = exp.outcome === 'clear';
  const isDefeated = exp.outcome === 'defeated';

  const titleText = isClear ? 'AREA CLEAR' : isDefeated ? '力尽きた' : '撤退';
  const accentColor = isClear ? Colors.gold : isDefeated ? Colors.danger : Colors.textSecondary;
  const iconName = isClear ? 'trophy' : isDefeated ? 'skull-crossbones' : 'exit-run';

  const bgOpacity   = useRef(new Animated.Value(0)).current;
  const cardScale   = useRef(new Animated.Value(0.85)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const titleScale  = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(bgOpacity,   { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(cardScale,   { toValue: 1, useNativeDriver: true, tension: 100, friction: 8 }),
      Animated.timing(cardOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start(() => {
      Animated.spring(titleScale, { toValue: 1, useNativeDriver: true, tension: 200, friction: 6 }).start();
    });
  }, []);

  return (
    <Animated.View style={[overlayStyles.bg, { opacity: bgOpacity }]}>
      <Animated.View style={[overlayStyles.card, { marginTop: insets.top + 24, marginBottom: insets.bottom + 24, opacity: cardOpacity, transform: [{ scale: cardScale }] }]}>
        <View style={[overlayStyles.accentBar, { backgroundColor: accentColor }]} />

        <View style={[overlayStyles.header, { borderBottomColor: accentColor + '55' }]}>
          <MaterialCommunityIcons name={iconName as any} size={32} color={accentColor} />
          <View style={{ flex: 1 }}>
            <Animated.Text style={[overlayStyles.titleText, { color: accentColor, transform: [{ scale: titleScale }] }]}>{titleText}</Animated.Text>
            <Text style={overlayStyles.areaText}>{areaName}  ·  {exp.currentFloor}階到達</Text>
          </View>
        </View>

        <ScrollView style={overlayStyles.body} showsVerticalScrollIndicator={false}>
          <View style={overlayStyles.statsRow}>
            {[
              { icon: 'database',       color: Colors.gold,       value: exp.goldEarned.toLocaleString(), label: 'Gold' },
              { icon: 'diamond-stone',  color: Colors.magicStone, value: String(exp.stonesEarned),       label: '宝石' },
              { icon: 'sword-cross',    color: Colors.danger,     value: String(exp.enemiesDefeated),    label: '討伐' },
              { icon: 'treasure-chest', color: Colors.gold,       value: String(exp.itemsFound.length),  label: 'アイテム' },
            ].map(s => (
              <View key={s.label} style={overlayStyles.statCell}>
                <MaterialCommunityIcons name={s.icon as any} size={18} color={s.color} />
                <Text style={overlayStyles.statValue}>{s.value}</Text>
                <Text style={overlayStyles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>

          {(exp.autoSoldCount ?? 0) > 0 && (
            <View style={overlayStyles.autoSoldNotice}>
              <MaterialCommunityIcons name="package-variant" size={13} color={Colors.textMuted} />
              <Text style={overlayStyles.autoSoldText}>
                倉庫満杯のため {exp.autoSoldCount} 件自動売却
              </Text>
            </View>
          )}

          {exp.itemsFound.length > 0 && (
            <View style={overlayStyles.itemSection}>
              <View style={overlayStyles.sectionHeaderRow}>
                <View style={overlayStyles.sectionLine} />
                <Text style={overlayStyles.sectionTitle}>入手アイテム</Text>
                <View style={overlayStyles.sectionLine} />
              </View>
              {exp.itemsFound.map(item => {
                const prefix = item.prefixId ? PREFIX_DATA.find(p => p.id === item.prefixId) : null;
                const isAcc = item.slot === 'Necklace' || item.slot === 'Ring';
                const stat = item.slot === 'Weapon'
                  ? `ATK ${Math.round(item.baseAtk * calcRefineMultiplier(item.refineLevel))}`
                  : isAcc && (item.baseHp ?? 0) > 0
                    ? `HP ${Math.round((item.baseHp ?? 0) * calcRefineMultiplier(item.refineLevel))}`
                    : `DEF ${Math.round(item.baseDef * calcRefineMultiplier(item.refineLevel))}`;
                const isRare = item.grade === 'S' || item.grade === 'SS' || item.grade === 'SSS';
                const label = [prefix?.name, item.itemName].filter(Boolean).join(' ');
                const equippedInSlot = item.slot === 'Ring'
                  ? (equipped.Ring1 && itemStatValue(item) > itemStatValue(equipped.Ring1)
                      ? equipped.Ring1 : equipped.Ring2)
                  : equipped[item.slot as keyof typeof equipped] as (typeof equipped)[keyof typeof equipped] | null;
                const isBetter = equippedInSlot
                  ? itemStatValue(item) > itemStatValue(equippedInSlot as any)
                  : true;
                return (
                  <View key={item.id} style={[overlayStyles.itemRow, isRare && { backgroundColor: GradeColors[item.grade] + '12' }, isBetter && overlayStyles.itemRowUpgrade]}>
                    <Text style={[overlayStyles.itemGrade, { color: GradeColors[item.grade] }]}>{item.grade}</Text>
                    <Text style={overlayStyles.itemSlot}>{SLOT_LABELS[item.slot]}</Text>
                    {label ? <Text style={overlayStyles.itemPrefix} numberOfLines={1}>{label}</Text> : null}
                    <Text style={overlayStyles.itemStat}>{stat}</Text>
                    {isBetter && (
                      <View style={overlayStyles.upgradeBadge}>
                        <MaterialCommunityIcons name="arrow-up-bold" size={9} color="#FFF" />
                        <Text style={overlayStyles.upgradeBadgeText}>UP</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* 自動周回トグル + 再探索 */}
        <View style={[overlayStyles.reExploreRow, { borderTopColor: accentColor + '44' }]}>
          <TouchableOpacity
            style={[overlayStyles.autoRepeatToggle, autoRepeat && overlayStyles.autoRepeatToggleOn]}
            onPress={() => { onToggleAutoRepeat(); }}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={autoRepeat ? 'repeat' : 'repeat-off'}
              size={13}
              color={autoRepeat ? Colors.potion : Colors.textMuted}
            />
            <Text style={[overlayStyles.autoRepeatToggleText, autoRepeat && { color: Colors.potion }]}>
              {autoRepeat ? '周回ON' : '周回OFF'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[overlayStyles.reExploreBtn, { borderColor: accentColor + '88', backgroundColor: accentColor + '18' }]}
            onPress={() => { onReExplore(); }}
          >
            <MaterialCommunityIcons name="sword-cross" size={15} color={accentColor} />
            <Text style={[overlayStyles.reExploreBtnText, { color: accentColor }]}>再探索</Text>
            {autoRepeat && countdown > 0 && (
              <View style={overlayStyles.countdownBadge}>
                <Text style={overlayStyles.countdownText}>{countdown}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
        <View style={overlayStyles.btnRow}>
          <TouchableOpacity style={overlayStyles.logBtn} onPress={onShowLog}>
            <MaterialCommunityIcons name="text-box-outline" size={15} color={Colors.textSecondary} />
            <Text style={overlayStyles.btnText}>ログ確認</Text>
          </TouchableOpacity>
          <TouchableOpacity style={overlayStyles.homeBtn} onPress={onClose}>
            <MaterialCommunityIcons name="home-variant" size={15} color={Colors.textSecondary} />
            <Text style={overlayStyles.btnText}>街へ戻る</Text>
          </TouchableOpacity>
        </View>
      </Animated.View>
    </Animated.View>
  );
};

// ─── 宝箱ポップアップ ──────────────────────────────────
interface TreasurePopupData {
  grade: Grade;
  text: string;
}

const TREASURE_PARTICLE_COUNT = 12;

const TreasurePopup: React.FC<{
  data: TreasurePopupData;
  bottomOffset: number;
  onDismiss: () => void;
}> = ({ data, bottomOffset, onDismiss }) => {
  const { grade, text } = data;
  const isRare = grade === 'S' || grade === 'SS' || grade === 'SSS';
  const isSSS  = grade === 'SSS';
  const isSS   = grade === 'SS';
  const color  = GradeColors[grade];

  const slideY    = useRef(new Animated.Value(100)).current;
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.82)).current;
  const glowAnim  = useRef(new Animated.Value(0)).current;
  const iconAnim  = useRef(new Animated.Value(0)).current;

  const particles = useMemo(() =>
    Array.from({ length: TREASURE_PARTICLE_COUNT }, (_, i) => ({
      angle: (i / TREASURE_PARTICLE_COUNT) * Math.PI * 2,
      dist:  42 + (i % 3) * 14,
      anim:  new Animated.Value(0),
      opac:  new Animated.Value(0),
      pColor: ([color, '#FFFFFF', Colors.gold] as string[])[i % 3],
    }))
  , []);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideY,    { toValue: 0, useNativeDriver: true, tension: 95, friction: 7 }),
      Animated.timing(fadeAnim,  { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: true, tension: 95, friction: 6 }),
    ]).start();

    if (isRare) {
      Animated.sequence([
        Animated.delay(160),
        Animated.spring(iconAnim, { toValue: -10, useNativeDriver: true, tension: 320, friction: 5 }),
        Animated.spring(iconAnim, { toValue: 0,   useNativeDriver: true, tension: 400, friction: 8 }),
      ]).start();

      particles.forEach((p, i) => {
        Animated.sequence([
          Animated.delay(i * 45),
          Animated.parallel([
            Animated.timing(p.opac, { toValue: 1, duration: 70,  useNativeDriver: true }),
            Animated.timing(p.anim, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          ]),
          Animated.timing(p.opac, { toValue: 0, duration: 220, useNativeDriver: true }),
        ]).start();
      });
    }

    if (isSS || isSSS) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, { toValue: 1, duration: 650, useNativeDriver: false }),
          Animated.timing(glowAnim, { toValue: 0, duration: 650, useNativeDriver: false }),
        ])
      ).start();
    }

    const delay = isSSS ? 3800 : isSS ? 3200 : isRare ? 2600 : 1800;
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(slideY,   { toValue: 100, duration: 280, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 0,   duration: 280, useNativeDriver: true }),
      ]).start(() => onDismiss());
    }, delay);

    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.View style={[
      tpStyles.container,
      {
        bottom: bottomOffset,
        borderColor: color,
        opacity: fadeAnim,
        transform: [{ translateY: slideY }, { scale: scaleAnim }],
      },
    ]}>
      {(isSS || isSSS) && (
        <Animated.View style={[
          tpStyles.glowOverlay,
          { backgroundColor: color, opacity: glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.04, 0.16] }) },
        ]} />
      )}

      {isRare && (
        <View style={tpStyles.particleLayer} pointerEvents="none">
          {particles.map((p, i) => {
            const tx = Math.cos(p.angle) * p.dist;
            const ty = Math.sin(p.angle) * p.dist;
            return (
              <Animated.View key={i} style={[
                tpStyles.dot,
                {
                  backgroundColor: p.pColor,
                  opacity: p.opac,
                  transform: [
                    { translateX: p.anim.interpolate({ inputRange: [0, 1], outputRange: [0, tx] }) },
                    { translateY: p.anim.interpolate({ inputRange: [0, 1], outputRange: [0, ty] }) },
                  ],
                },
              ]} />
            );
          })}
        </View>
      )}

      {isSSS && (
        <View style={[tpStyles.headerRow, { borderBottomColor: color + '55' }]}>
          <Text style={[tpStyles.headerStars, { color }]}>✦ ✦ ✦</Text>
          <Text style={[tpStyles.headerLabel, { color }]}>LEGENDARY DROP</Text>
          <Text style={[tpStyles.headerStars, { color }]}>✦ ✦ ✦</Text>
        </View>
      )}
      {isSS && (
        <View style={[tpStyles.headerRow, { borderBottomColor: color + '44' }]}>
          <Text style={[tpStyles.headerStars, { color }]}>★ ★</Text>
          <Text style={[tpStyles.headerLabel, { color }]}>ULTRA RARE DROP</Text>
          <Text style={[tpStyles.headerStars, { color }]}>★ ★</Text>
        </View>
      )}

      <View style={tpStyles.body}>
        <Animated.View style={{ transform: [{ translateY: iconAnim }] }}>
          <MaterialCommunityIcons
            name="treasure-chest"
            size={isSSS ? 32 : isSS ? 28 : isRare ? 24 : 20}
            color={color}
          />
        </Animated.View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={tpStyles.gradeRow}>
            <View style={[tpStyles.gradeTag, { borderColor: color, backgroundColor: color + '20' }]}>
              <Text style={[tpStyles.gradeTagText, { color }]}>{grade}</Text>
            </View>
            <Text style={tpStyles.gotLabel}>宝箱を発見！</Text>
          </View>
          <Text
            style={[tpStyles.itemText, { color: isRare ? color : Colors.textPrimary }]}
            numberOfLines={2}
          >
            {text}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
};

const tpStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  glowOverlay: { ...StyleSheet.absoluteFillObject },
  particleLayer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: { position: 'absolute', width: 7, height: 7, borderRadius: 4 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
  },
  headerStars: { fontSize: 11, fontWeight: '800', letterSpacing: 3 },
  headerLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 2.5 },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  gradeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gradeTag: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  gradeTagText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },
  gotLabel: { color: Colors.textMuted, fontSize: 10 },
  itemText: { fontSize: 13, fontWeight: '700', lineHeight: 18 },
});

// ─── ボス撃破演出オーバーレイ ─────────────────────────────
const BossVictoryOverlay: React.FC = () => {
  const flash = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.3)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(flash,       { toValue: 1, duration: 150, useNativeDriver: true }),
        Animated.spring(scale,       { toValue: 1, tension: 200, friction: 6, useNativeDriver: true }),
        Animated.timing(textOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]),
      Animated.delay(1400),
      Animated.parallel([
        Animated.timing(flash,       { toValue: 0, duration: 500, useNativeDriver: true }),
        Animated.timing(textOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  return (
    <Animated.View style={[bossVStyles.overlay, { opacity: flash }]} pointerEvents="none">
      <Animated.View style={[bossVStyles.content, { transform: [{ scale }] }]}>
        <MaterialCommunityIcons name="trophy" size={52} color={Colors.gold} />
        <Animated.Text style={[bossVStyles.title, { opacity: textOpacity }]}>BOSS DEFEATED</Animated.Text>
        <Animated.Text style={[bossVStyles.sub, { opacity: textOpacity }]}>ボスを撃破した！</Animated.Text>
      </Animated.View>
    </Animated.View>
  );
};
const bossVStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(90, 40, 0, 0.80)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 50,
  },
  content: { alignItems: 'center', gap: 12 },
  title: {
    color: Colors.gold,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 2, height: 2 },
    textShadowRadius: 4,
  },
  sub: { color: '#FFE0A0', fontSize: FontSize.md, fontWeight: '700', letterSpacing: 2 },
});

// ─── ログ行：マウント時に右からスライドイン ──────────────────
const AnimatedLogRow: React.FC<{ entry: DisplayEntry }> = ({ entry }) => {
  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(12)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 220, friction: 14 }),
    ]).start();
  }, []);
  return (
    <Animated.View style={{ opacity: fadeAnim, transform: [{ translateX: slideAnim }] }}>
      <LogRow entry={entry} />
    </Animated.View>
  );
};

// ─── タイマー遅延計算（常に最新のspeedSettingsを直接参照）──────
// 絶対に expedition.stepIntervalMs は使わない
function calcNextTickDelay(): number {
  const st = useGameStore.getState();
  const exp = st.expedition;
  if (!exp?.isActive) return 1500;
  if (exp.combat && !exp.combat.isFinished) {
    return st.speedSettings?.combatMs ?? COMBAT_TURN_INTERVAL_MS;
  }
  const stats = computeStats(st);
  return calcStepIntervalMs(st, stats, exp.areaType);
}

// ─── メイン画面 ────────────────────────────────────────
export const ExplorationScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const isFocused = useIsFocused();
  const state = useGameStore();
  const tickStep = useGameStore(s => s.tickStep);
  const stats = computeStats(state);
  const exp = state.expedition;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [resultDismissed, setResultDismissed] = useState(false);
  const listRef = useRef<FlatList>(null);
  const insets = useSafeAreaInsets();

  const [autoRepeatCountdown, setAutoRepeatCountdown] = useState(0);
  const arTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const headerHpAnim = useRef(new Animated.Value(1)).current;

  const cancelAutoRepeat = () => {
    if (arTimerRef.current) { clearInterval(arTimerRef.current); arTimerRef.current = null; }
    setAutoRepeatCountdown(0);
  };
  const [bossVictory, setBossVictory] = useState(false);
  const prevBossFinished = useRef(false);

  // ─── タイマーループ（完全書き直し）────────────────────────
  // doTick は毎レンダーで最新版に差し替わる ref パターン
  const doTick = useRef<() => void>(() => {});
  doTick.current = () => {
    // タイマーをクリア
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    // 探索が有効か確認
    if (!useGameStore.getState().expedition?.isActive) return;
    // 1ステップ処理
    tickStep();
    // ステップ後の状態を確認
    if (!useGameStore.getState().expedition?.isActive) return;
    // 次チックをスケジュール（常に最新の speedSettings で計算）
    timerRef.current = setTimeout(() => doTick.current(), calcNextTickDelay());
  };

  // リザルト表示リセット
  useEffect(() => {
    if (exp?.isActive) setResultDismissed(false);
  }, [exp?.isActive]);

  // 探索開始・終了でタイマーを制御
  useEffect(() => {
    if (exp?.isActive) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => doTick.current(), calcNextTickDelay());
    } else {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [exp?.isActive]);

  // スピード設定変更を探索中に即反映
  const currentSpeedSettings = useGameStore(s => s.speedSettings);
  useEffect(() => {
    if (!useGameStore.getState().expedition?.isActive) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => doTick.current(), calcNextTickDelay());
  }, [currentSpeedSettings]);

  // 自動繰り返しカウントダウン（撤退以外の結果 + 周回ON時）
  useEffect(() => {
    if (arTimerRef.current) { clearInterval(arTimerRef.current); arTimerRef.current = null; }
    setAutoRepeatCountdown(0);

    if (!isFocused || !exp || exp.isActive || !exp.outcome || exp.outcome === 'retreat' || !state.autoRepeat) {
      return;
    }

    let count = 3;
    const areaId = exp.areaId;
    setAutoRepeatCountdown(count);
    arTimerRef.current = setInterval(() => {
      count--;
      if (count <= 0) {
        if (arTimerRef.current) { clearInterval(arTimerRef.current); arTimerRef.current = null; }
        setAutoRepeatCountdown(0);
        state.beginExpedition(areaId);
      } else {
        setAutoRepeatCountdown(count);
      }
    }, 1000);

    return () => {
      if (arTimerRef.current) { clearInterval(arTimerRef.current); arTimerRef.current = null; }
    };
  }, [isFocused, exp?.isActive, exp?.outcome, state.autoRepeat]);

  // ─── ボス撃破検知 ─────────────────────────────────────
  useEffect(() => {
    const isBossFinished = exp?.combat?.isBoss && exp.combat.isFinished;
    if (isBossFinished && !prevBossFinished.current) {
      prevBossFinished.current = true;
      setBossVictory(true);
      setTimeout(() => setBossVictory(false), 2200);
    }
    if (!exp?.combat?.isBoss) prevBossFinished.current = false;
  }, [exp?.combat?.isFinished, exp?.combat?.isBoss]);

  // ─── 宝箱ポップアップ管理 ──────────────────────────────
  const lastShownTreasureId = useRef<string | null>(null);
  const [activeTreasure, setActiveTreasure] = useState<TreasurePopupData | null>(null);

  // 新しい探索開始時にリセット
  useEffect(() => {
    if (exp?.isActive) {
      lastShownTreasureId.current = null;
      setActiveTreasure(null);
    }
  }, [exp?.isActive]);

  // 新しい宝箱ログを検知してポップアップ表示
  const logLength = exp?.log?.length ?? 0;
  useEffect(() => {
    if (!exp?.log) return;
    const treasures = exp.log.filter(e => e.type === 'treasure');
    if (treasures.length === 0) return;
    const latest = treasures[treasures.length - 1];
    if (latest.id === lastShownTreasureId.current) return;
    lastShownTreasureId.current = latest.id;
    const grade = parseTreasureGrade(latest.text);
    if (grade) setActiveTreasure({ grade, text: latest.text });
  }, [logLength]);

  const rawHpForAnim = exp?.combat ? exp.combat.playerHpCurrent : state.player.currentHp;
  useEffect(() => {
    const pct = Math.max(0, Math.min(1, rawHpForAnim / stats.maxHp));
    Animated.spring(headerHpAnim, { toValue: pct, useNativeDriver: false, tension: 55, friction: 12 }).start();
  }, [rawHpForAnim]);

  if (!exp) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <Text style={styles.emptyText}>探索していません</Text>
        <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate('MainTabs', { screen: 'Explore' } as any)}>
          <Text style={styles.emptyBtnText}>ダンジョン選択へ</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const area = AREAS.find(a => a.id === exp.areaId);
  const combat = exp.combat;
  const currentHp = combat ? combat.playerHpCurrent : state.player.currentHp;
  const hpPct = Math.max(0, Math.min(1, currentHp / stats.maxHp));
  const hpLost = stats.maxHp - currentHp;

  const allEntries: DisplayEntry[] = [];
  exp.log.forEach(e => {
    allEntries.push({ id: e.id, kind: resolveKind(e), text: e.text });
  });
  if (combat) {
    combat.combatLog.forEach((cl, idx) => {
      let kind: EntryKind;
      if (cl.actor === 'player') {
        if (cl.isCrit) kind = 'combat-player-crit';
        else if (cl.heal) kind = 'combat-player-heal';
        else kind = 'combat-player';
      } else {
        kind = 'combat-enemy';
      }
      allEntries.push({ id: cl.id ?? `cl-${exp.areaId}-${exp.currentFloor}-${cl.turn}-${cl.actor}-${idx}`, kind, text: cl.text });
    });
  }

  const AREA_TYPE_COLORS: Record<string, string> = {
    QuietPassage:  Colors.textMuted,
    MonsterDen:    Colors.danger,
    GoldenVein:    Colors.gold,
    HealingSpring: Colors.potion,
    EliteHunting:  '#C62828',
    MysticLibrary: Colors.magicStone,
    CursedSwamp:   '#7B1FA2',
    AncientRuins:  '#8D6E63',
  };
  const areaTypeColor = AREA_TYPE_COLORS[exp.areaType] ?? Colors.textMuted;
  const hpBarColor = hpPct > 0.5 ? Colors.potion : hpPct > 0.25 ? Colors.boss : Colors.danger;
  const inCombat = !!(combat && !combat.isFinished);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* ─── ヘッダー ─── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.areaName}>{area?.name ?? 'ダンジョン'}</Text>
          <View style={styles.headerBadgeRow}>
            <View style={styles.floorBadge}>
              <MaterialCommunityIcons name="layers" size={9} color={Colors.textSecondary} />
              <Text style={styles.floorBadgeText}>{exp.currentFloor}F</Text>
            </View>
            {!inCombat && (
              <View style={[styles.areaTypeBadge, { borderColor: areaTypeColor + '66' }]}>
                <Text style={[styles.areaTypeText, { color: areaTypeColor }]}>
                  {AREA_TYPE_LABELS[exp.areaType]}
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* HPバー（戦闘外のみ表示） */}
        {!inCombat && (
          <View style={styles.headerRight}>
            <View style={styles.hpRow}>
              <MaterialCommunityIcons name="heart" size={11} color={hpBarColor} />
              <Text style={[styles.hpText, { color: hpBarColor }]}>
                {Math.round(Math.max(0, currentHp)).toLocaleString()}
                <Text style={styles.hpMax}> / {stats.maxHp.toLocaleString()}</Text>
              </Text>
              {hpLost > 0 && (
                <Text style={styles.hpLost}>-{Math.round(hpLost).toLocaleString()}</Text>
              )}
            </View>
            <View style={styles.hpBarBg}>
              <Animated.View style={[styles.hpBarFill, {
                width: headerHpAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                backgroundColor: hpBarColor,
              }]} />
            </View>
          </View>
        )}
      </View>

      {/* ─── ログ ─── */}
      <FlatList
        ref={listRef}
        data={allEntries}
        keyExtractor={e => e.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        renderItem={({ item }) => <AnimatedLogRow entry={item} />}
      />

      {/* ─── 戦闘中パネル（ログ下・ボトムバー上） ─── */}
      {inCombat && combat && (
        <CombatPanel combat={combat} maxHp={stats.maxHp} />
      )}

      {/* ─── ボトムバー ─── */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + Spacing.sm }]}>
        <View style={styles.bottomRow}>
          <TouchableOpacity
            style={[styles.autoRepeatBtn, state.autoRepeat && styles.autoRepeatBtnActive]}
            onPress={() => state.toggleAutoRepeat()}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={state.autoRepeat ? 'repeat' : 'repeat-off'}
              size={14}
              color={state.autoRepeat ? Colors.accent : Colors.textMuted}
            />
            <Text style={[styles.autoRepeatText, state.autoRepeat && { color: Colors.accent }]}>
              {state.autoRepeat ? '周回ON' : '周回OFF'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.autoRepeatBtn, state.autoChain && styles.autoChainBtnActive]}
            onPress={() => state.toggleAutoChain()}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name="arrow-right-circle"
              size={14}
              color={state.autoChain ? Colors.potion : Colors.textMuted}
            />
            <Text style={[styles.autoRepeatText, state.autoChain && { color: Colors.potion }]}>
              {state.autoChain ? '連鎖ON' : '連鎖OFF'}
            </Text>
          </TouchableOpacity>
          {exp.isActive ? (
            <TouchableOpacity style={styles.retreatBtn} onPress={() => state.retreatExpedition()}>
              <MaterialCommunityIcons name="exit-run" size={15} color={Colors.textSecondary} />
              <Text style={styles.retreatText}>撤退</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.homeBtn} onPress={() => navigation.navigate('MainTabs', { screen: 'Home' } as any)}>
              <MaterialCommunityIcons name="home-variant" size={15} color={Colors.accent} />
              <Text style={styles.homeBtnText}>街へ戻る</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ─── 宝箱ポップアップ ─── */}
      {activeTreasure && exp.isActive && (
        <TreasurePopup
          data={activeTreasure}
          bottomOffset={insets.bottom + 72}
          onDismiss={() => setActiveTreasure(null)}
        />
      )}

      {/* ─── ボス撃破演出 ─── */}
      {bossVictory && <BossVictoryOverlay />}

      {/* ─── リザルト ─── */}
      {!exp.isActive && exp.outcome !== null && !resultDismissed && (
        <ResultOverlay
          exp={exp}
          areaName={area?.name ?? 'ダンジョン'}
          onClose={() => navigation.navigate('MainTabs', { screen: 'Home' } as any)}
          onShowLog={() => setResultDismissed(true)}
          onReExplore={() => { cancelAutoRepeat(); setResultDismissed(true); state.beginExpedition(exp.areaId); }}
          insets={insets}
          autoRepeat={state.autoRepeat}
          onToggleAutoRepeat={() => state.toggleAutoRepeat()}
          countdown={autoRepeatCountdown}
        />
      )}
    </View>
  );
};

// ─── スタイル ──────────────────────────────────────────
const rowStyles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderLeftWidth: 3,
    borderRadius: 4,
    paddingVertical: 5,
    paddingHorizontal: Spacing.sm,
    marginVertical: 1,
    marginHorizontal: Spacing.sm,
    gap: 7,
  },
  cardIndent: { marginLeft: 28 },
  icon: { marginTop: 1 },
  cardText: { flex: 1, fontSize: 12, lineHeight: 18 },

  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 8,
    marginHorizontal: Spacing.md,
    gap: 5,
  },
  stepLine: { flex: 1, height: 1, backgroundColor: Colors.borderLight },
  stepText: { color: Colors.textSecondary, fontSize: 11, fontWeight: '600', letterSpacing: 1 },

  systemText: {
    color: Colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    marginVertical: 3,
    fontStyle: 'italic',
  },

  // ボス遭遇
  bossEncounterCard: {
    marginHorizontal: Spacing.sm,
    marginVertical: 6,
    borderWidth: 1.5,
    borderColor: Colors.boss + '99',
    borderRadius: 8,
    backgroundColor: '#FFF0E8',
    overflow: 'hidden',
  },
  bossEncounterInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
  },
  bossEncounterText: {
    color: Colors.boss,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    flex: 1,
  },

  // クリット
  critCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
    borderLeftColor: Colors.gold,
    borderRadius: 4,
    paddingVertical: 6,
    paddingHorizontal: Spacing.sm,
    marginVertical: 2,
    marginHorizontal: Spacing.sm,
    gap: 8,
    backgroundColor: '#FFF8E0',
  },
  critText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
    color: '#7A5A00',
    letterSpacing: 0.3,
  },

  // SSS専用
  sssCard: {
    marginHorizontal: Spacing.sm,
    marginVertical: 6,
    borderWidth: 2,
    borderColor: GradeColors['SSS'],
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: GradeColors['SSS'] + '12',
  },
  sssHeader: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    backgroundColor: GradeColors['SSS'] + '22',
    borderBottomWidth: 1,
    borderBottomColor: GradeColors['SSS'] + '55',
  },
  sssStars: { color: GradeColors['SSS'], fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  sssBadge: { fontSize: 18, fontWeight: '900', letterSpacing: 3 },
});

const cpStyles = StyleSheet.create({
  panel: {
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderTopWidth: 2,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: 8,
    gap: 4,
    overflow: 'visible',
  },
  floatContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  bossBadge: {
    backgroundColor: Colors.boss + '22',
    borderWidth: 1,
    borderColor: Colors.boss,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  bossBadgeText: { color: Colors.boss, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  hpFrac: { color: Colors.textMuted, fontSize: 10, fontWeight: '600' },
  barBg: {
    height: 7,
    backgroundColor: Colors.surface,
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: 4,
  },
  barFill: { height: '100%', borderRadius: 3 },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    shadowColor: '#8B4A00',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  headerLeft: { gap: 5, flex: 1 },
  areaName: { color: Colors.textPrimary, fontSize: FontSize.md, fontWeight: '800', letterSpacing: 0.5 },
  headerBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  floorBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  floorBadgeText: { color: Colors.textPrimary, fontSize: 10, fontWeight: '700' },
  areaTypeBadge: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  areaTypeText: { fontSize: 10, fontWeight: '600' },

  headerRight: { alignItems: 'flex-end', gap: 3 },
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  hpText: { fontSize: 10, fontWeight: '700' },
  hpMax: { color: Colors.textMuted, fontWeight: '400' },
  hpLost: { color: Colors.danger, fontSize: 10, fontWeight: '600' },
  hpBarBg: {
    width: 90, height: 5,
    backgroundColor: Colors.surface,
    borderRadius: 3,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  hpBarFill: { height: '100%', borderRadius: 2 },

  list: { flex: 1 },
  listContent: { paddingVertical: Spacing.sm, paddingBottom: Spacing.xl },

  bottomBar: {
    paddingTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  bottomRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  autoRepeatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  autoRepeatBtnActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + '15',
  },
  autoChainBtnActive: {
    borderColor: Colors.potion,
    backgroundColor: Colors.potion + '15',
  },
  autoRepeatText: { color: Colors.textMuted, fontSize: 10, fontWeight: '600' },
  retreatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  retreatText: { color: Colors.textSecondary, fontSize: FontSize.sm },
  homeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: 6,
    backgroundColor: Colors.accent + '15',
    borderWidth: 1,
    borderColor: Colors.accent,
  },
  homeBtnText: { color: Colors.accent, fontSize: FontSize.sm, fontWeight: '700', letterSpacing: 1 },
  emptyText: { color: Colors.textSecondary, fontSize: FontSize.md, textAlign: 'center', marginTop: 80, marginBottom: 20 },
  emptyBtn: {
    alignSelf: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + '15',
  },
  emptyBtnText: { color: Colors.accent, fontSize: FontSize.sm, fontWeight: '600' },
});

const overlayStyles = StyleSheet.create({
  bg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 14, 0, 0.82)',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    zIndex: 100,
  },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    maxHeight: '88%',
    shadowColor: '#8B4A00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  accentBar: { height: 4, width: '100%' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
  },
  titleText: { fontSize: 20, fontWeight: '900', letterSpacing: 3 },
  areaText: { color: Colors.textMuted, fontSize: FontSize.xs, marginTop: 2 },
  body: { padding: Spacing.md },
  statsRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  statCell: { flex: 1, alignItems: 'center', paddingVertical: Spacing.md, gap: 3 },
  statValue: { color: Colors.textPrimary, fontSize: FontSize.lg, fontWeight: '700' },
  statLabel: { color: Colors.textMuted, fontSize: FontSize.xs },
  itemSection: { gap: 4 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  sectionLine: { flex: 1, height: 1, backgroundColor: Colors.borderLight },
  sectionTitle: { color: Colors.textMuted, fontSize: FontSize.xs, letterSpacing: 2 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderRadius: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  itemGrade: { fontSize: 11, fontWeight: '700', width: 24, textAlign: 'center' },
  itemSlot: { color: Colors.textMuted, fontSize: 11, width: 40 },
  itemPrefix: { color: Colors.magicDust, fontSize: 11, flex: 1 },
  itemStat: { color: Colors.textSecondary, fontSize: 11, fontWeight: '600' },
  itemRowUpgrade: { borderLeftWidth: 2, borderLeftColor: Colors.potion },
  upgradeBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: Colors.potion, borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  upgradeBadgeText: { color: '#FFF', fontSize: 9, fontWeight: '800' },
  autoSoldNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  autoSoldText: { color: Colors.textMuted, fontSize: FontSize.xs },
  reExploreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.surfaceElevated,
  },
  autoRepeatToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  autoRepeatToggleOn: { borderColor: Colors.potion, backgroundColor: Colors.potion + '15' },
  autoRepeatToggleText: { color: Colors.textMuted, fontSize: 10, fontWeight: '700' },
  reExploreBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  reExploreBtnText: { fontSize: FontSize.sm, fontWeight: '800', letterSpacing: 2 },
  countdownBadge: {
    backgroundColor: Colors.potion,
    borderRadius: 10,
    width: 20, height: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  countdownText: { color: '#FFF', fontSize: 11, fontWeight: '900' },
  btnRow: { flexDirection: 'row', backgroundColor: Colors.surface },
  logBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: Spacing.md,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  homeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: Spacing.md,
  },
  btnText: { color: Colors.textSecondary, fontSize: FontSize.sm },
});
