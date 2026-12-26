import { describe, expect, it } from 'vitest';

import { itemsOn } from '@/lib/day';
import { sampleTables } from '@/lib/sample';
import { preference, ticksOf, trimDays, widgetDays } from '@/lib/widget';

const today = '2026-12-24';
const tables = sampleTables(today, 'ko');

describe('widget', () => {
  it('shows each day with what is left first', () => {
    const days = widgetDays(tables, today, 3, 'ko');
    expect(days.map((d) => d.date)).toEqual([today, '2026-12-25', '2026-12-26']);
    const [first] = days;
    expect(first!.number).toBe('24');
    expect(first!.bars).toHaveLength(18);
    expect(first!.items).toHaveLength(itemsOn(tables, today).length);
    const states = first!.items.map((i) => i.done);
    expect(states).toEqual([...states].sort((a, b) => Number(a) - Number(b)));
  });

  it('keeps the count of a long day but not every title', () => {
    const [day] = widgetDays(tables, today, 1, 'en');
    const long = { ...day!, items: Array.from({ length: 30 }, (_, i) => ({ ...day!.items[0]!, key: `k${i}` })) };
    const [short] = trimDays([long]);
    expect(short!.items).toHaveLength(30);
    expect(short!.items.filter((i) => i.title)).toHaveLength(12);
  });

  it('reads ticks back out of an Android preferences file', () => {
    const props = { days: [], ticks: { [`${today}/a&b<"c">'d'`]: true, [`${today}/e`]: false } };
    const text = JSON.stringify(props).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    const xml = `<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n    <string name="other">1</string>\n    <string name="__expo_widgets_Today_props">${text}</string>\n</map>`;
    expect(ticksOf(preference(xml, '__expo_widgets_Today_props'))).toEqual(props.ticks);
    expect(preference(xml, 'missing')).toBeNull();
    expect(ticksOf(null)).toEqual({});
    expect(ticksOf({ ticks: { nonsense: true, [`${today}/x`]: 'yes' } })).toEqual({});
  });
});
