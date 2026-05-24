import React, { useRef, useEffect } from 'react';
import { StyleSheet, Animated } from 'react-native';
import { Grade } from '../types';
import { GradeColors, FontSize } from '../constants/theme';

interface Props {
  grade: Grade;
  small?: boolean;
}

export const GradeTag: React.FC<Props> = ({ grade, small }) => {
  const size = small ? FontSize.xs : FontSize.sm;
  const color = GradeColors[grade];
  const isSSS = grade === 'SSS';
  const isSS  = grade === 'SS';
  const isRare = isSSS || isSS;

  const shimmer = useRef(new Animated.Value(1)).current;
  const scale   = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isRare) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(shimmer, { toValue: isSSS ? 0.45 : 0.6, duration: isSSS ? 500 : 700, useNativeDriver: true }),
          Animated.spring(scale,   { toValue: isSSS ? 1.12 : 1.06, useNativeDriver: true, tension: 200, friction: 8 }),
        ]),
        Animated.parallel([
          Animated.timing(shimmer, { toValue: 1, duration: isSSS ? 500 : 700, useNativeDriver: true }),
          Animated.spring(scale,   { toValue: 1, useNativeDriver: true, tension: 200, friction: 8 }),
        ]),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.Text
      style={[
        styles.tag,
        { color, fontSize: size },
        isRare && { opacity: shimmer, transform: [{ scale }] },
      ]}
    >
      [{grade}]
    </Animated.Text>
  );
};

const styles = StyleSheet.create({
  tag: {
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
});
