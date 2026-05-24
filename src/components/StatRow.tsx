import React from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Colors, FontSize, Spacing } from '../constants/theme';

interface Props {
  label: string;
  value: string | number;
  valueColor?: string;
  animScale?: Animated.Value;
}

export const StatRow: React.FC<Props> = ({ label, value, valueColor, animScale }) => (
  <View style={styles.row}>
    <Text style={styles.label}>{label}</Text>
    {animScale ? (
      <Animated.Text style={[styles.value, valueColor ? { color: valueColor } : null, { transform: [{ scale: animScale }] }]}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </Animated.Text>
    ) : (
      <Text style={[styles.value, valueColor ? { color: valueColor } : null]}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </Text>
    )}
  </View>
);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#1A1A1A',
  },
  label: {
    color: Colors.textSecondary,
    fontSize: FontSize.sm,
  },
  value: {
    color: Colors.textPrimary,
    fontSize: FontSize.sm,
    fontWeight: '600',
  },
});
