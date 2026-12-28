import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

export const CARD_LOOP_MS = 9000;

/** Two looping 0→1 values, or null while Reduce Motion is on (everything then rests in place). */
export function useLoops() {
  const cards = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const [still, setStill] = useState(true);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (alive) setStill(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => { alive = false; sub?.remove(); };
  }, []);
  useEffect(() => {
    if (still) return;
    const loop = (v: Animated.Value, duration: number) => {
      v.setValue(0);
      return Animated.loop(Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    };
    const all = Animated.parallel([loop(cards, CARD_LOOP_MS), loop(bob, 4000)]);
    all.start();
    return () => all.stop();
  }, [still, cards, bob]);
  return still ? null : { cards, bob };
}

/** A gentle up-and-down drift of `dy` points, driven by the looping `bob` value. */
export function bobMotion(bob: Animated.Value, dy: number) {
  return { transform: [{ translateY: bob.interpolate({
    inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1],
    outputRange: [0, 0.7 * dy, dy, 0.7 * dy, 0, -0.7 * dy, -dy, -0.7 * dy, 0],
  }) }] };
}
