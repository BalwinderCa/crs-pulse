import { createNavigationContainerRef, StackActions } from '@react-navigation/native';
import type { RootStackParamList } from '@/types';

/** Where a tapped notification leads. */
export type PushTarget =
  | { screen: 'Draws' }
  | { screen: 'ProcessingTimes' }
  | { screen: 'MyTimeline' }
  | { screen: 'Community'; aorMonth: string | null };

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// A tap that launched the app arrives before the navigator exists.
let pending: PushTarget | null = null;
let tapped = false;

/** Whether a notification tap has opened a screen in this run. */
export const openedFromPush = (): boolean => tapped;

function go(target: PushTarget): void {
  // Never skip onboarding.
  if (navigationRef.getCurrentRoute()?.name === 'Onboarding') return;
  if (target.screen === 'ProcessingTimes') {
    navigationRef.navigate('ProcessingTimes');
    return;
  }
  // popTo, so a screen open above the tabs is closed instead of a second Main being stacked.
  navigationRef.dispatch(StackActions.popTo('Main', target.screen === 'Draws'
    ? { screen: 'Draws' }
    // `at` makes a repeat tap apply again.
    : target.screen === 'MyTimeline' ? { screen: 'Timeline', params: { mine: Date.now() } }
    : { screen: 'Timeline', params: { community: { aorMonth: target.aorMonth, at: Date.now() } } }));
}

export function openFromPush(target: PushTarget): void {
  tapped = true;
  if (navigationRef.isReady()) go(target);
  else pending = target;
}

/** Called by the NavigationContainer once it is ready. */
export function flushPendingPush(): void {
  const target = pending;
  pending = null;
  if (target) go(target);
}
