import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { WelcomeSlide } from '@/features/onboarding/components/WelcomeSlide';

describe('WelcomeSlide', () => {
  it('keeps the disclaimer and wires Next and Skip', () => {
    const onNext = jest.fn();
    const onSkip = jest.fn();
    const { getByText } = render(<WelcomeSlide width={390} languageButton={null} onNext={onNext} onSkip={onSkip} />);
    expect(getByText(/disclaimer/)).toBeTruthy();
    fireEvent.press(getByText(/next/));
    expect(onNext).toHaveBeenCalledTimes(1);
    fireEvent.press(getByText(/skip/));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
