import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useProSeenStore } from '../proSeenStore';

const LOOP_MS = 3000;

/**
 * The header's crown. Until the Pro page has been opened once it wiggles, with a soft ring spreading behind it, every
 * three seconds. It rests on screens that aren't showing and while Reduce Motion is on.
 */
export function ProCrown({ color }: { color: string }) {
  const seen = useProSeenStore((st) => st.seen);
  const focused = useIsFocused();
  const [still, setStill] = useState(true);
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    void useProSeenStore.getState().load();
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (alive) setStill(on); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => { alive = false; sub?.remove(); };
  }, []);

  const moving = seen === false && focused && !still;
  useEffect(() => {
    if (!moving) return undefined;
    v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: LOOP_MS, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => { loop.stop(); v.setValue(0); };
  }, [moving, v]);

  const crown = {
    transform: [
      { scale: v.interpolate({ inputRange: [0, 0.08, 0.32, 0.42, 1], outputRange: [1, 1.16, 1.16, 1, 1] }) },
      { rotate: v.interpolate({
        inputRange: [0, 0.08, 0.14, 0.2, 0.26, 0.32, 0.42, 1],
        outputRange: ['0deg', '-14deg', '12deg', '-10deg', '8deg', '-4deg', '0deg', '0deg'],
      }) },
    ],
  };
  const ring = {
    opacity: v.interpolate({ inputRange: [0, 0.06, 0.6, 1], outputRange: [0, 0.35, 0, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.6, 1.5, 1.5] }) }],
  };

  return (
    <>
      {moving && <Animated.View pointerEvents="none" style={[s.ring, { backgroundColor: color }, ring]} />}
      <Animated.View style={crown}>
        <MaterialCommunityIcons name="crown" size={30} color={color} />
      </Animated.View>
    </>
  );
}

const s = StyleSheet.create({
  // Centred on the 30 pt crown inside the button's 2 pt padding.
  ring: { position: 'absolute', top: 0, left: 0, width: 34, height: 34, borderRadius: 17 },
});
