import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { DayStrip } from '@/components/day-strip';
import { Screen } from '@/components/screen';
import { Divider, Row } from '@/components/ui/controls';
import { Text } from '@/components/ui/text';
import { useDay } from '@/features/tasks/use-day';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { addDays, range } from '@/lib/date';
import { activeStreak, dayStats } from '@/lib/stats';
import { useData } from '@/stores/data';
import { useSettings } from '@/stores/settings';

/** Phone only: a short look back and the way to everything that has no tab of its own. */
export default function MeScreen() {
  const t = useT();
  const router = useRouter();
  const { today, minutes } = useNow();
  const { name, avatarColor } = useSettings();
  const tables = useData((s) => s.tables);
  const { strip, items, done } = useDay(today);
  const streak = activeStreak(dayStats(tables, range(addDays(today, -120), 121)));

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 22 }}>
        <Avatar name={name || 'D'} color={avatarColor} size={56} />
        <View style={{ flex: 1 }}>
          <Text variant="title" accessibilityRole="header">
            {name || t('me')}
          </Text>
          <Text variant="body" tone="ink3">
            {streak > 1 ? t('streakLine', { count: streak }) : t('streakStart')}
          </Text>
        </View>
      </View>
      <DayStrip strip={strip} now={minutes} height={40} label={t('doneOf', { done, total: items.length })} />
      <View style={{ marginTop: 22 }}>
        <Row icon="search" title={t('search')} detail={t('searchHintShort')} onPress={() => router.navigate('/search')} />
        <Row icon="insights" title={t('insights')} detail={t('insightsHint')} onPress={() => router.navigate('/insights')} />
        <Row icon="review" title={t('review')} detail={t('reviewLead')} onPress={() => router.navigate('/review')} />
        <Row icon="journal" title={t('journal')} detail={t('journalLead')} onPress={() => router.navigate('/journal')} />
        <Row icon="focus" title={t('focus')} detail={t('focusLead')} onPress={() => router.navigate('/focus')} />
        <Row icon="planner" title={t('planner')} detail={t('plannerLead')} onPress={() => router.navigate('/planner')} />
        <Divider style={{ marginVertical: 10 }} />
        <Row icon="settings" title={t('settings')} onPress={() => router.navigate('/settings')} />
      </View>
    </Screen>
  );
}
