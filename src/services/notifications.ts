import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { translate } from '@/i18n';
import { clock, todayKey } from '@/lib/date';
import { upcomingReminders } from '@/lib/reminders';
import { getTables } from '@/stores/data';
import { endsAt, useFocus } from '@/stores/focus';
import { useSettings } from '@/stores/settings';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function askPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    // Android 13 only shows the question once a channel exists.
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: translate('reminders'),
      // eslint-disable-next-line import/namespace -- exported through a file the rule cannot follow
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  return current.granted || (await Notifications.requestPermissionsAsync()).granted;
}

/** Opens the right screen when a message from a friend is tapped, also when that tap starts the app. */
export function watchNotificationTaps(open: (url: '/friends' | '/focus') => void) {
  const handle = (response: Notifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url;
    if (url !== '/friends' && url !== '/focus') return;
    Notifications.clearLastNotificationResponse();
    open(url);
  };
  handle(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

const at = (date: Date): Notifications.NotificationTriggerInput => ({
  type: Notifications.SchedulableTriggerInputTypes.DATE,
  date,
  channelId: CHANNEL,
});

let running = Promise.resolve();

/** Replaces everything scheduled with what the data says now. Runs one at a time. */
export function refreshReminders() {
  running = running.then(schedule).catch((error: unknown) => console.warn('Reminders failed', error));
  return running;
}

async function schedule() {
  await Notifications.cancelAllScheduledNotificationsAsync();
  const { reminders, eveningReminder } = useSettings.getState();
  const focus = useFocus.getState();
  const end = endsAt(focus);
  if (!(await Notifications.getPermissionsAsync()).granted) return;

  if (end && end > Date.now()) {
    await Notifications.scheduleNotificationAsync({
      identifier: 'focus',
      content: { title: translate(focus.phase === 'break' ? 'breakOver' : 'focusOver'), sound: true },
      trigger: at(new Date(end)),
    });
  }
  if (!reminders) return;

  for (const r of upcomingReminders(getTables(), todayKey(), new Date())) {
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: r.title, body: translate('startsAt', { time: clock(r.start) }), sound: true },
      trigger: at(r.at),
    });
  }
  if (eveningReminder !== null) {
    await Notifications.scheduleNotificationAsync({
      identifier: 'evening',
      content: { title: translate('closeDay'), body: translate('closeDayHint') },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: Math.floor(eveningReminder / 60),
        minute: eveningReminder % 60,
        channelId: CHANNEL,
      },
    });
  }
}
