import { useEffect, useRef } from 'react';
import { track } from '@/services/analyticsService';

/** Counts a calculator visit where something was changed. The input itself is never sent. */
export function useCalculatorUsed(calculator: 'fsw' | 'sinp' | 'bcpnp', input: object): void {
  const initial = useRef(input);
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || input === initial.current) return;
    sent.current = true;
    track('calculator_used', { calculator });
  }, [calculator, input]);
}
