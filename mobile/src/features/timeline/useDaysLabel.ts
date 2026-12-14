import { useTranslation } from 'react-i18next';
import { differenceInDays, parseISO } from 'date-fns';

/** "12 / days ago", "Today" or "3 / days left" for a milestone date. */
export function useDaysLabel() {
  const { t } = useTranslation();
  return (dateStr: string): { value: string; sub: string; future: boolean } => {
    const diff = differenceInDays(new Date(), parseISO(dateStr));
    if (diff === 0) return { value: t('timeline.today'), sub: '', future: false };
    if (diff > 0)  return { value: String(diff), sub: diff === 1 ? t('timeline.dayAgo') : t('timeline.daysAgo'), future: false };
    return { value: String(Math.abs(diff)), sub: t('timeline.daysLeft'), future: true };
  };
}
