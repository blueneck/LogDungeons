import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGameStore } from '../store/gameStore';
import { Colors, FontSize, Spacing } from '../constants/theme';
import { SpeedSettings } from '../types';

const PRESETS: { label: string; values: SpeedSettings }[] = [
  { label: '低速', values: { baseStepMs: 2500, minStepMs: 1200, combatMs: 1500 } },
  { label: '標準', values: { baseStepMs: 1500, minStepMs: 700,  combatMs: 900  } },
  { label: '快速', values: { baseStepMs: 900,  minStepMs: 400,  combatMs: 500  } },
  { label: '高速', values: { baseStepMs: 500,  minStepMs: 200,  combatMs: 250  } },
];

// プリセットボタン：プレスバウンス + アクティブ時ゴールドグロー
const PresetBtn: React.FC<{
  label: string;
  active: boolean;
  onPress: () => void;
}> = ({ label, active, onPress }) => {
  const scale    = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(glowAnim, { toValue: active ? 1 : 0, duration: 180, useNativeDriver: false }).start();
  }, [active]);

  const bg = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.surfaceElevated, Colors.accent + '30'],
  });
  const border = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.border, Colors.accent],
  });

  const handlePress = () => {
    Animated.sequence([
      Animated.spring(scale, { toValue: 0.88, useNativeDriver: true, tension: 600, friction: 4 }),
      Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 7 }),
    ]).start();
    onPress();
  };

  return (
    <Animated.View style={{ flex: 1, transform: [{ scale }] }}>
      <TouchableOpacity onPress={handlePress} activeOpacity={0.8}>
        <Animated.View style={[styles.presetBtn, { backgroundColor: bg, borderColor: border }]}>
          <Text style={[styles.presetLabel, active && styles.presetLabelActive]}>{label}</Text>
        </Animated.View>
      </TouchableOpacity>
    </Animated.View>
  );
};

// 保存ボタン：フラッシュエフェクト
const ApplyBtn: React.FC<{ onPress: () => void }> = ({ onPress }) => {
  const flash = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;

  const handlePress = () => {
    Animated.parallel([
      Animated.sequence([
        Animated.spring(scale, { toValue: 0.95, useNativeDriver: true, tension: 400, friction: 5 }),
        Animated.spring(scale, { toValue: 1,    useNativeDriver: true, tension: 200, friction: 8 }),
      ]),
      Animated.sequence([
        Animated.timing(flash, { toValue: 1, duration: 60,  useNativeDriver: false }),
        Animated.timing(flash, { toValue: 0, duration: 500, useNativeDriver: false }),
      ]),
    ]).start();
    onPress();
  };

  const bg = flash.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.accent, '#FFFFFF'],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity onPress={handlePress} activeOpacity={0.8}>
        <Animated.View style={[styles.applyBtn, { backgroundColor: bg }]}>
          <Text style={styles.applyBtnText}>保存して適用</Text>
        </Animated.View>
      </TouchableOpacity>
    </Animated.View>
  );
};

function SpeedRow({
  label, desc, value, onChange,
}: {
  label: string; desc: string; value: number; onChange: (v: number) => void;
}) {
  const [text, setText] = useState(String(value));
  const highlight = useRef(new Animated.Value(0)).current;

  const commit = () => {
    const n = parseInt(text, 10);
    if (!isNaN(n) && n >= 50 && n <= 9999) {
      onChange(n);
    } else {
      setText(String(value));
    }
  };

  const step = (delta: number) => {
    const next = Math.max(50, Math.min(9999, value + delta));
    onChange(next);
    setText(String(next));
    Animated.sequence([
      Animated.timing(highlight, { toValue: 1, duration: 80,  useNativeDriver: false }),
      Animated.timing(highlight, { toValue: 0, duration: 320, useNativeDriver: false }),
    ]).start();
  };

  React.useEffect(() => { setText(String(value)); }, [value]);

  const inputBg = highlight.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.surfaceElevated, Colors.accent + '33'],
  });

  return (
    <View style={styles.row}>
      <View style={styles.rowLeft}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDesc}>{desc}</Text>
      </View>
      <View style={styles.rowRight}>
        <TouchableOpacity style={styles.stepBtn} onPress={() => step(-100)} activeOpacity={0.7}>
          <Text style={styles.stepBtnText}>－</Text>
        </TouchableOpacity>
        <Animated.View style={[styles.inputWrap, { backgroundColor: inputBg }]}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            onBlur={commit}
            onSubmitEditing={commit}
            keyboardType="number-pad"
            selectTextOnFocus
          />
        </Animated.View>
        <Text style={styles.msLabel}>ms</Text>
        <TouchableOpacity style={styles.stepBtn} onPress={() => step(100)} activeOpacity={0.7}>
          <Text style={styles.stepBtnText}>＋</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// セクションマウントアニメーション
function useMountSlide(delay: number) {
  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(20)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity,    { toValue: 1, duration: 260, delay, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay, useNativeDriver: true, tension: 90, friction: 9 }),
    ]).start();
  }, []);
  return { opacity, transform: [{ translateY }] };
}

export const SettingsScreen: React.FC = () => {
  const state = useGameStore();
  const insets = useSafeAreaInsets();
  const saved = state.speedSettings;
  const [draft, setDraft] = useState<SpeedSettings>({ ...saved });
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const titleStyle   = useMountSlide(0);
  const preset0Style = useMountSlide(60);
  const preset1Style = useMountSlide(120);
  const preset2Style = useMountSlide(180);
  const applyStyle   = useMountSlide(240);

  const applyPreset = (preset: SpeedSettings, label: string) => {
    setDraft({ ...preset });
    setActivePreset(label);
  };

  const apply = () => {
    if (draft.minStepMs >= draft.baseStepMs) {
      Alert.alert('設定エラー', '最小間隔はベース間隔より小さくしてください。');
      return;
    }
    state.setSpeedSettings(draft);
    Alert.alert('保存しました', '探索中のスピードにも即座に反映されます。');
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.md, paddingBottom: insets.bottom + 40 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Animated.View style={titleStyle}>
        <Text style={styles.title}>スピード設定</Text>
        <Text style={styles.subtitle}>探索・戦闘の表示速度を調整します</Text>
      </Animated.View>

      {/* プリセット */}
      <Animated.View style={[styles.section, preset0Style]}>
        <Text style={styles.sectionTitle}>プリセット</Text>
        <View style={styles.presetRow}>
          {PRESETS.map(p => (
            <PresetBtn
              key={p.label}
              label={p.label}
              active={activePreset === p.label}
              onPress={() => applyPreset(p.values, p.label)}
            />
          ))}
        </View>
      </Animated.View>

      {/* 探索設定 */}
      <Animated.View style={[styles.section, preset1Style]}>
        <Text style={styles.sectionTitle}>探索</Text>
        <SpeedRow
          label="ベース間隔"
          desc="強化・アーティファクトなしのステップ間隔"
          value={draft.baseStepMs}
          onChange={v => setDraft(d => ({ ...d, baseStepMs: v }))}
        />
        <SpeedRow
          label="最小間隔"
          desc="強化・アーティファクト込みの下限"
          value={draft.minStepMs}
          onChange={v => setDraft(d => ({ ...d, minStepMs: v }))}
        />
      </Animated.View>

      {/* 戦闘設定 */}
      <Animated.View style={[styles.section, preset2Style]}>
        <Text style={styles.sectionTitle}>戦闘</Text>
        <SpeedRow
          label="ターン間隔"
          desc="戦闘ログ1行ごとの表示間隔"
          value={draft.combatMs}
          onChange={v => setDraft(d => ({ ...d, combatMs: v }))}
        />
      </Animated.View>

      <Animated.View style={applyStyle}>
        <ApplyBtn onPress={apply} />
      </Animated.View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { paddingHorizontal: Spacing.lg },

  title: {
    color: Colors.textPrimary,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  subtitle: {
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    marginBottom: Spacing.lg,
  },

  section: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    marginBottom: Spacing.md,
    overflow: 'hidden',
  },
  sectionTitle: {
    color: Colors.gold,
    fontSize: FontSize.xs,
    fontWeight: '700',
    letterSpacing: 2,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    backgroundColor: Colors.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  rowLeft: { flex: 1 },
  rowLabel: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: '600' },
  rowDesc: { color: Colors.textMuted, fontSize: FontSize.xs, marginTop: 2 },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: Colors.textPrimary, fontSize: 16, lineHeight: 20 },

  inputWrap: {
    borderWidth: 1,
    borderColor: Colors.accent,
    borderRadius: 6,
    overflow: 'hidden',
  },
  input: {
    width: 64,
    height: 32,
    color: Colors.textPrimary,
    fontSize: FontSize.sm,
    fontWeight: '700',
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  msLabel: { color: Colors.textMuted, fontSize: FontSize.xs },

  presetRow: {
    flexDirection: 'row',
    padding: Spacing.md,
    gap: 8,
  },
  presetBtn: {
    paddingVertical: 10,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
  },
  presetLabel: { color: Colors.textPrimary, fontSize: FontSize.sm, fontWeight: '600' },
  presetLabelActive: { color: Colors.accent, fontWeight: '800' },

  applyBtn: {
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
    overflow: 'hidden',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: FontSize.md,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
