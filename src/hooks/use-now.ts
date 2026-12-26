import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { nowMinutes, toKey } from '@/lib/date';

/** Current date and minute; refreshes on the minute and whenever the app comes back. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20);
    };
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000) + 20);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return { today: toKey(now), minutes: nowMinutes(now), epoch: now.getTime() };
}
