import React from 'react';
import { View } from 'react-native';
import { Text } from '@/components/common/AppText';

/** Small "PRO" tag next to a locked feature. */
export function ProBadge({ accent, label }: { accent: string; label: string }) {
  return (
    <View style={{ backgroundColor: accent, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Text style={{ color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 }}>{label}</Text>
    </View>
  );
}
