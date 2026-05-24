import { Grade } from '../types';

export const Colors = {
  background:       '#F4ECDA',   // 羊皮紙
  surface:          '#EDE0C4',   // 少し濃い羊皮紙
  surfaceElevated:  '#E4D4A8',   // 更に濃い（カード上面など）
  border:           '#C4A060',   // 温かみのある金色ボーダー
  borderLight:      '#D8BB80',   // 薄めの金色
  textPrimary:      '#1C0E00',   // 深いセピア
  textSecondary:    '#5A3A18',   // 中間茶
  textMuted:        '#9C7A50',   // 薄い茶
  gold:             '#B8870A',   // ダークゴールデンロッド
  magicStone:       '#7B2DBE',   // 深い紫
  magicDust:        '#9F55E0',   // ミディアムパープル
  potion:           '#1A7A40',   // 深い緑
  danger:           '#A31515',   // 深紅
  boss:             '#B84400',   // バーントオレンジ
  accent:           '#8B1A1A',   // クリムゾン
  exp:              '#1A6B35',   // フォレストグリーン
};

export const GradeColors: Record<Grade, string> = {
  E:   '#616161',
  D:   '#37474F',
  C:   '#2E7D32',
  B:   '#1565C0',
  A:   '#6A1B9A',
  S:   '#B8870A',
  SS:  '#C62828',
  SSS: '#BF360C',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export const FontSize = {
  xs: 10,
  sm: 12,
  md: 14,
  lg: 16,
  xl: 20,
  xxl: 28,
};
