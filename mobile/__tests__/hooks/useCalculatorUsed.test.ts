import { renderHook } from '@testing-library/react-native';
import { useCalculatorUsed } from '@/hooks/useCalculatorUsed';
import { track } from '@/services/analyticsService';

jest.mock('@/services/analyticsService', () => ({ track: jest.fn(), setProFlag: jest.fn() }));

describe('useCalculatorUsed', () => {
  it('counts one change per visit, and nothing for just opening', () => {
    const first = { age: 30 };
    const { rerender } = renderHook((input: object) => useCalculatorUsed('fsw', input), { initialProps: first });
    rerender(first);
    expect(track).not.toHaveBeenCalled();

    rerender({ age: 31 });
    rerender({ age: 32 });
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('calculator_used', { calculator: 'fsw' });
  });
});
