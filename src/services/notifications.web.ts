import { translate } from '@/i18n';
import { clock, dateAt, todayKey } from '@/lib/date';
import { upcomingReminders } from '@/lib/reminders';
import { getTables } from '@/stores/data';
import { endsAt, useFocus } from '@/stores/focus';
import { useSettings } from '@/stores/settings';

/** Browsers can only remind while Daylog is open in a tab or as an installed app. */
export async function askPermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'default') return (await Notification.requestPermission()) === 'granted';
  return Notification.permission === 'granted';
}

/** The service worker brings the tab forward by itself. */
export const watchNotificationTaps = (_open: (url: '/friends') => void) => () => {};

let timers: ReturnType<typeof setTimeout>[] = [];

async function show(title: string, body: string, tag: string) {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) await registration.showNotification(title, { body, tag, icon: '/icon-192.png' });
  else new Notification(title, { body, tag });
}

export async function refreshReminders() {
  timers.forEach(clearTimeout);
  timers = [];
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const now = Date.now();
  const later = (when: number, title: string, body: string, tag: string) => {
    const wait = when - now;
    if (wait > 0 && wait < 86_400_000) timers.push(setTimeout(() => void show(title, body, tag), wait));
  };
  const { reminders, eveningReminder } = useSettings.getState();
  const focus = useFocus.getState();
  const end = endsAt(focus);
  if (end) later(end, translate(focus.phase === 'break' ? 'breakOver' : 'focusOver'), '', 'focus');
  if (!reminders) return;
  for (const r of upcomingReminders(getTables(), todayKey(), new Date()))
    later(r.at.getTime(), r.title, translate('startsAt', { time: clock(r.start) }), r.id);
  if (eveningReminder !== null)
    later(dateAt(todayKey(), eveningReminder).getTime(), translate('closeDay'), translate('closeDayHint'), 'evening');
}
