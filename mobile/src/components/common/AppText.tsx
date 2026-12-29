import React from 'react';
import { StyleSheet, Text as RNText, type TextProps } from 'react-native';
import { useProfileStore } from '@/store/profileStore';
import { fontFamilyFor } from '@/theme/fonts';

/**
 * Honour Dynamic Type, but cap it so the largest accessibility sizes can't shatter fixed layouts (tab bar, score
 * gauge, cards). A tighter maxFontSizeMultiplier on one Text still wins. TextInputs pass this themselves: React 19
 * ignores defaultProps on both.
 */
export const FONT_SCALE_CAP = 1.6;

/** react-native's Text in the font picked in Settings (Appearance → Font). */
export function Text({ style, ...rest }: TextProps) {
  const font = useProfileStore((s) => s.profile?.font ?? 'system');
  const flat = StyleSheet.flatten(style);
  // An explicit fontFamily (e.g. a monospace digit) wins over the app font.
  const family = flat?.fontFamily ? null : fontFamilyFor(font, flat?.fontWeight);
  return (
    <RNText
      maxFontSizeMultiplier={FONT_SCALE_CAP}
      {...rest}
      style={family ? [style, { fontFamily: family, fontWeight: 'normal' }] : style}
    />
  );
}
