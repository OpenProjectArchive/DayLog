import { useRouter } from 'expo-router';

import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n';

export default function NotFound() {
  const t = useT();
  const router = useRouter();
  return (
    <Screen title={t('notFound')}>
      <Button label={t('goToday')} onPress={() => router.replace('/')} style={{ alignSelf: 'flex-start' }} />
    </Screen>
  );
}
