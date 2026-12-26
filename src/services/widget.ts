import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { translate } from '@/i18n';
import { dateAt, todayKey } from '@/lib/date';
import { itemsOn } from '@/lib/day';
import { preference, ticksOf, trimDays, widgetDays, type WidgetProps } from '@/lib/widget';
import { toggleDone } from '@/stores/actions';
import { getTables } from '@/stores/data';
import { useSettings } from '@/stores/settings';
import { accents, palettes, type Scheme } from '@/theme/tokens';

/** Expo Go and builds made before the widget have no such module; the app then goes on without one. */
const available = Platform.OS !== 'web' && requireOptionalNativeModule('ExpoWidgets') !== null;
// eslint-disable-next-line @typescript-eslint/no-require-imports -- must not load where the module is missing
const load = () => (require('@/widgets/today-widget') as typeof import('@/widgets/today-widget')).default;

/** Ticks made on the widget. They are kept there until the app asks, even if it was closed. */
async function readTicks(): Promise<Record<string, boolean>> {
  if (Platform.OS === 'ios') {
    const entries = await load().getTimeline();
    return Object.assign({}, ...entries.map((e) => ticksOf(e.props)));
  }
  // Android has no call for this, but the file it writes to belongs to the app.
  const file = new File(Paths.document.uri.replace(/files\/?$/, 'shared_prefs/expo.modules.widgets.xml'));
  return file.exists ? ticksOf(preference(await file.text(), '__expo_widgets_Today_props')) : {};
}

function applyTicks(ticks: Record<string, boolean>) {
  for (const [id, done] of Object.entries(ticks)) {
    const cut = id.indexOf('/');
    const item = itemsOn(getTables(), id.slice(0, cut)).find((i) => i.key === id.slice(cut + 1));
    if (item && item.done !== done) toggleDone(item);
  }
}

const colorsOf = (scheme: Scheme) => {
  const { surface, ink, ink2, night } = palettes[scheme];
  return { surface, ink, ink2, line: night, accent: accents[useSettings.getState().accent][scheme].strong };
};

let queue = Promise.resolve();

/** Takes over what was ticked on the widget, then draws it anew. One at a time, so no tick is lost. */
export function syncWidget() {
  if (!available) return;
  queue = queue
    .then(async () => {
      applyTicks(await readTicks().catch(() => ({})));
      const days = trimDays(widgetDays(getTables(), todayKey(), 4, useSettings.getState().language));
      const props: WidgetProps = {
        days,
        ticks: {},
        text: {
          count: translate('doneOf', { done: '{done}', total: '{total}' }),
          empty: translate('nothingPlanned'),
          done: translate('done'),
          open: translate('notDone'),
        },
        colors: { light: colorsOf('light'), dark: colorsOf('dark') },
      };
      if (Platform.OS === 'ios')
        load().updateTimeline(days.map((day, i) => ({ date: i ? dateAt(day.date, 0) : new Date(), props: { ...props, days: [day] } })));
      else load().updateSnapshot(props);
    })
    .catch((error) => console.warn('Could not update the widget', error));
}

/** While the app is open, a tick on the widget shows in it at once. */
export function watchWidget() {
  if (!available) return () => {};
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- as above
  const { addUserInteractionListener } = require('expo-widgets') as typeof import('expo-widgets');
  const sub = addUserInteractionListener(() => syncWidget());
  return () => sub.remove();
}
