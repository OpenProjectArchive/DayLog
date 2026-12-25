import { useRouter } from 'expo-router';

import { Segmented } from '@/components/ui/controls';
import { useT } from '@/i18n';
import { useLayout } from '@/theme';

/** On phones goals and habits share one tab. */
export function GrowTabs({ value }: { value: 'goals' | 'habits' }) {
  const t = useT();
  const router = useRouter();
  const { isPhone } = useLayout();
  if (!isPhone) return null;
  return (
    <Segmented
      label={t('goals')}
      value={value}
      onChange={(next) => router.navigate(next === 'goals' ? '/goals' : '/habits')}
      options={[
        { value: 'goals', label: t('goals') },
        { value: 'habits', label: t('habits') },
      ]}
      style={{ marginBottom: 20 }}
    />
  );
}
