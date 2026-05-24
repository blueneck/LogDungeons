import React, { useRef, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Animated } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useGameStore } from '../store/gameStore';
import { Colors, FontSize, Spacing } from '../constants/theme';

const EXCHANGE_RATE_DUST_TO_STONE = 30;
const EXCHANGE_RATE_GOLD_TO_DUST = 200;

// リソース値変化時バウンス
function useBouncyValue(value: number) {
  const scale = useRef(new Animated.Value(1)).current;
  const prev = useRef(value);
  useEffect(() => {
    if (value !== prev.current) {
      prev.current = value;
      Animated.sequence([
        Animated.spring(scale, { toValue: 1.3, useNativeDriver: true, tension: 500, friction: 4 }),
        Animated.spring(scale, { toValue: 1,   useNativeDriver: true, tension: 300, friction: 8 }),
      ]).start();
    }
  }, [value]);
  return scale;
}

// マウントスライドイン
function useMountSlide(delay: number) {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(24)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 260, delay, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay, useNativeDriver: true, tension: 90, friction: 9 }),
    ]).start();
  }, []);
  return { opacity, transform: [{ translateY }] };
}

// 交換ボタン：スケールバウンス + 成功フラッシュ
const ExchangeBtn: React.FC<{
  label: string;
  disabled: boolean;
  onPress: () => void;
}> = ({ label, disabled, onPress }) => {
  const scale    = useRef(new Animated.Value(1)).current;
  const flash    = useRef(new Animated.Value(0)).current;
  const [didFlash, setDidFlash] = useState(false);

  const handlePress = () => {
    if (disabled) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 0.82, useNativeDriver: true, tension: 600, friction: 4 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 7 }),
    ]).start();
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 80, useNativeDriver: false }),
      Animated.timing(flash, { toValue: 0, duration: 400, useNativeDriver: false }),
    ]).start();
    setDidFlash(true);
    onPress();
  };

  const bg = flash.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.accent + '18', Colors.accent + '66'],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity
        style={[xStyles.btn, disabled && xStyles.btnDisabled]}
        onPress={handlePress}
        disabled={disabled}
        activeOpacity={0.8}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 6, backgroundColor: bg }]} />
        <Text style={[xStyles.btnText, disabled && xStyles.btnTextDisabled]}>{label}</Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

const xStyles = StyleSheet.create({
  btn: {
    backgroundColor: Colors.accent + '18',
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    overflow: 'hidden',
  },
  btnDisabled: { borderColor: Colors.border, backgroundColor: Colors.background },
  btnText: { color: Colors.accent, fontSize: FontSize.xs, fontWeight: '700' },
  btnTextDisabled: { color: Colors.textMuted },
});

// リソースセル
const ResCell: React.FC<{ icon: string; color: string; value: string; label: string }> = ({ icon, color, value, label }) => {
  const numVal = parseInt(value.replace(/,/g, ''), 10) || 0;
  const scale = useBouncyValue(numVal);
  return (
    <View style={styles.resCell}>
      <MaterialCommunityIcons name={icon as any} size={18} color={color} />
      <Animated.Text style={[styles.resValue, { color, transform: [{ scale }] }]}>{value}</Animated.Text>
      <Text style={styles.resLabel}>{label}</Text>
    </View>
  );
};

export const ShopScreen: React.FC = () => {
  const state = useGameStore();

  const canExchangeDust = state.magicDust >= EXCHANGE_RATE_DUST_TO_STONE;
  const canExchangeGold = state.gold >= EXCHANGE_RATE_GOLD_TO_DUST;

  const exchangeDustToStone = () => {
    if (!canExchangeDust) return;
    useGameStore.setState({
      magicDust: state.magicDust - EXCHANGE_RATE_DUST_TO_STONE,
      magicStones: state.magicStones + 1,
    });
    state.saveGame();
  };

  const exchangeGoldToDust = () => {
    if (!canExchangeGold) return;
    useGameStore.setState({
      gold: state.gold - EXCHANGE_RATE_GOLD_TO_DUST,
      magicDust: state.magicDust + 1,
    });
    state.saveGame();
  };

  const titleStyle  = useMountSlide(0);
  const resStyle    = useMountSlide(60);
  const card1Style  = useMountSlide(120);
  const card2Style  = useMountSlide(190);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Animated.Text style={[styles.title, titleStyle]}>ショップ</Animated.Text>

      {/* 所持リソース */}
      <Animated.View style={[styles.resourceCard, resStyle]}>
        <ResCell icon="database"      color={Colors.gold}       value={state.gold.toLocaleString()} label="Gold" />
        <ResCell icon="diamond-stone" color={Colors.magicStone} value={String(state.magicStones)}   label="宝石" />
        <ResCell icon="shimmer"       color={Colors.magicDust}  value={String(state.magicDust)}     label="精霊粉" />
      </Animated.View>

      <Text style={styles.sectionTitle}>素材交換</Text>

      <Animated.View style={[styles.card, card1Style]}>
        <View style={styles.exchangeRow}>
          <View style={styles.exchangeFrom}>
            <MaterialCommunityIcons name="shimmer" size={22} color={Colors.magicDust} />
            <Text style={[styles.exchangeAmt, { color: Colors.magicDust }]}>精霊粉 × {EXCHANGE_RATE_DUST_TO_STONE}</Text>
          </View>
          <MaterialCommunityIcons name="arrow-right-bold" size={18} color={Colors.textMuted} />
          <View style={styles.exchangeTo}>
            <MaterialCommunityIcons name="diamond-stone" size={22} color={Colors.magicStone} />
            <Text style={[styles.exchangeAmt, { color: Colors.magicStone }]}>宝石 × 1</Text>
          </View>
          <ExchangeBtn label="交換" disabled={!canExchangeDust} onPress={exchangeDustToStone} />
        </View>
        <Text style={styles.exchangeNote}>所持: 精霊粉 {state.magicDust} / 必要 {EXCHANGE_RATE_DUST_TO_STONE}</Text>
      </Animated.View>

      <Animated.View style={[styles.card, card2Style]}>
        <View style={styles.exchangeRow}>
          <View style={styles.exchangeFrom}>
            <MaterialCommunityIcons name="database" size={22} color={Colors.gold} />
            <Text style={[styles.exchangeAmt, { color: Colors.gold }]}>Gold × {EXCHANGE_RATE_GOLD_TO_DUST}</Text>
          </View>
          <MaterialCommunityIcons name="arrow-right-bold" size={18} color={Colors.textMuted} />
          <View style={styles.exchangeTo}>
            <MaterialCommunityIcons name="shimmer" size={22} color={Colors.magicDust} />
            <Text style={[styles.exchangeAmt, { color: Colors.magicDust }]}>精霊粉 × 1</Text>
          </View>
          <ExchangeBtn label="交換" disabled={!canExchangeGold} onPress={exchangeGoldToDust} />
        </View>
        <Text style={styles.exchangeNote}>所持: Gold {state.gold.toLocaleString()} / 必要 {EXCHANGE_RATE_GOLD_TO_DUST}</Text>
      </Animated.View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.md },
  title: { color: Colors.textPrimary, fontSize: FontSize.xl, fontWeight: 'bold', marginBottom: Spacing.md },
  sectionTitle: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    letterSpacing: 1,
    fontWeight: '700',
    marginBottom: Spacing.sm,
    marginTop: Spacing.sm,
  },

  resourceCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
    overflow: 'hidden',
  },
  resCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: 3,
    borderRightWidth: 1,
    borderRightColor: Colors.borderLight,
  },
  resValue: { fontSize: FontSize.md, fontWeight: '800' },
  resLabel: { color: Colors.textMuted, fontSize: 9 },

  card: {
    backgroundColor: Colors.surface,
    borderRadius: 8,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  exchangeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: 6 },
  exchangeFrom: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  exchangeTo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  exchangeAmt: { fontSize: FontSize.sm, fontWeight: '700' },
  exchangeNote: { color: Colors.textMuted, fontSize: FontSize.xs },
});
