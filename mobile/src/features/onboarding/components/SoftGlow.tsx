import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useAccentColor } from '@/hooks/useAccentColor';

/** The soft accent and orange glow behind both onboarding pages. Fills its parent. */
export function SoftGlow() {
  const accent = useAccentColor();
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <RadialGradient id="glowR" cx="98%" cy="45%" rx="65%" ry="48%">
          <Stop offset="0" stopColor={accent} stopOpacity={0.24} /><Stop offset="1" stopColor={accent} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="glowL" cx="0%" cy="60%" rx="65%" ry="42%">
          <Stop offset="0" stopColor="#FF9A56" stopOpacity={0.3} /><Stop offset="1" stopColor="#FF9A56" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#glowR)" />
      <Rect width="100%" height="100%" fill="url(#glowL)" />
    </Svg>
  );
}
