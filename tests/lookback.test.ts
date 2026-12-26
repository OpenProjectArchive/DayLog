import { describe, expect, it } from 'vitest';

import { fromBackup, toBackup } from '@/lib/backup';
import { occurrenceId } from '@/lib/day';
import { compareCategories, compareTasks, efforts, usualTime, verdict } from '@/lib/effort';
import { buildReview, spanOf } from '@/lib/review';
import { sampleTables } from '@/lib/sample';
import { highlight, search, wordsOf } from '@/lib/search';
import { upgradeTables } from '@/lib/upgrade';

import { make, tables } from './factory';

const at = '2026-12-20T03:00:00.000Z';

describe('plan against timer', () => {
  const data = tables({
    tasks: [
      make('tasks', 'a', { title: '논문 읽기', duration: 60, doneAt: at, date: '2026-12-20' }),
      make('tasks', 'b', { title: '논문 읽기 ', duration: 60, doneAt: at, date: '2026-12-21' }),
      make('tasks', 'open', { title: '논문 읽기', duration: 60, date: '2026-12-22' }),
      make('tasks', 'daily', { title: 'Review', duration: 30, date: '2026-12-01', recurrence: { freq: 'daily', interval: 1, weekdays: [], until: null } }),
    ],
    occurrences: [make('occurrences', occurrenceId('daily', '2026-12-20'), { taskId: 'daily', date: '2026-12-20', doneAt: at })],
    focusSessions: [
      // One task worked on over two days is still one piece of work.
      make('focusSessions', '1', { taskId: 'a', date: '2026-12-19', seconds: 3000 }),
      make('focusSessions', '2', { taskId: 'a', date: '2026-12-20', seconds: 2400 }),
      make('focusSessions', '3', { taskId: 'b', date: '2026-12-21', seconds: 5400 }),
      make('focusSessions', '4', { taskId: 'open', date: '2026-12-22', seconds: 60 }),
      make('focusSessions', '5', { taskId: 'daily', date: '2026-12-20', seconds: 1800 }),
      make('focusSessions', '6', { taskId: 'daily', date: '2026-12-21', seconds: 1800 }),
      make('focusSessions', '7', { taskId: null, seconds: 1800 }),
    ],
  });

  it('counts finished tasks only, repeating ones day by day', () => {
    expect(efforts(data).map((e) => [e.title.trim(), e.planned, e.actual])).toEqual([
      ['논문 읽기', 60, 90], ['논문 읽기', 60, 90], ['Review', 30, 30],
    ]);
  });
  it('compares tasks of the same name', () => {
    expect(compareTasks(efforts(data))).toMatchObject([{ count: 2, planned: 60, actual: 90, ratio: 1.5 }]);
    expect(compareCategories(efforts(data))).toMatchObject([{ key: 'c1', count: 3 }]);
    expect([verdict(1.5), verdict(1.1), verdict(0.5)]).toEqual(['longer', 'same', 'shorter']);
  });
  it('suggests a length after two times', () => {
    expect(usualTime(data, '논문 읽기')).toEqual({ minutes: 90, count: 2 });
    expect(usualTime(data, 'Review')).toBeNull();
    expect(usualTime(data, '')).toBeNull();
  });
});

describe('search', () => {
  const data = tables({
    tasks: [
      make('tasks', 'old', { title: '논문 읽기', date: '2026-11-02' }),
      make('tasks', 'note', { title: 'Meeting', note: '그림 3 가져가기.\n논문 초안도', date: '2026-12-02' }),
      make('tasks', 'step', { title: 'Trip', date: null, steps: [{ id: 's', title: 'Book the hotel' }] }),
      make('tasks', 'gone', { title: '논문 버리기', deletedAt: at }),
    ],
    reflections: [make('reflections', '2026-12-10', { date: '2026-12-10', good: '논문이 술술 읽혔다' })],
    goals: [make('goals', 'g', { title: 'Paper' })],
    milestones: [make('milestones', 'm', { goalId: 'g', title: 'Full draft' })],
    routines: [make('routines', 'r', { title: 'Morning', items: [{ id: 'i', title: 'Stretch', categoryId: 'c1', start: null, duration: 10 }] })],
  });
  const found = (q: string) => search(data, q).map((h) => h.id);

  it('looks through tasks, notes, steps, journal, goals and routines, newest first', () => {
    expect(found('논문')).toEqual(['2026-12-10', 'note', 'old']);
    expect(found('HOTEL')).toEqual(['step']);
    expect(found('draft')).toEqual(['g']);
    expect(found('stretch')).toEqual(['r']);
    expect(found('  ')).toEqual([]);
  });
  it('needs every word, wherever it is', () => {
    expect(found('meeting 그림')).toEqual(['note']);
    expect(found('meeting 호텔')).toEqual([]);
  });
  it('finds Korean by first consonants', () => {
    expect(found('ㄴㅁ ㅇㄱ')).toEqual(['old']);
  });
  it('says where a match was when it is not the title', () => {
    expect(search(data, 'meeting 논문')[0]!.text).toBe('그림 3 가져가기. 논문 초안도');
    expect(search(data, '읽기')[0]!.text).toBe('');
  });
  it('marks the matching letters', () => {
    expect(highlight('논문 읽기, 논문', wordsOf('논문'))).toEqual([
      { text: '논문', hit: true }, { text: ' 읽기, ', hit: false }, { text: '논문', hit: true },
    ]);
    expect(highlight('논문', wordsOf('ㅁ'))).toEqual([{ text: '논', hit: false }, { text: '문', hit: true }]);
  });
});

describe('review', () => {
  it('covers whole weeks and months', () => {
    expect(spanOf('week', '2026-12-24', 1)).toEqual({ from: '2026-12-21', to: '2026-12-27' });
    expect(spanOf('week', '2026-12-24', 0)).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(spanOf('month', '2028-02-10', 1)).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
  it('leaves the days ahead out of the totals', () => {
    const data = tables({
      categories: [make('categories', 'c1')],
      tasks: [
        make('tasks', '1', { date: '2026-12-22', doneAt: at }),
        make('tasks', '2', { date: '2026-12-23' }),
        make('tasks', '3', { date: '2026-12-26' }),
        make('tasks', '4', { date: '2026-12-15', doneAt: at }),
      ],
      reflections: [
        make('reflections', '2026-12-22', { date: '2026-12-22', mood: 3, good: ' Walk ' }),
        make('reflections', '2026-12-23', { date: '2026-12-23', mood: 5 }),
      ],
    });
    const review = buildReview(data, 'week', '2026-12-24', 1, '2026-12-24');
    expect(review).toMatchObject({ done: 1, total: 2, doneBefore: 1, habits: null, mood: 5 });
    expect(review.good).toEqual([{ date: '2026-12-22', text: 'Walk' }]);
    expect(review.categories).toMatchObject([{ id: 'c1', count: 1 }]);
    expect(review.days.filter((d) => d.future)).toHaveLength(3);
    expect(buildReview(data, 'week', '2026-11-04', 1, '2026-12-24')).toMatchObject({ done: 0, total: 0, doneBefore: null, mood: null });
  });
});

describe('older records', () => {
  it('gain the fields added since', () => {
    const { steps, stepsDone, ...old } = make('tasks', 't');
    const next = upgradeTables({ tasks: { t: old as never } });
    expect(next.tasks.t).toEqual({ ...old, steps, stepsDone });
    expect(next.routines).toEqual({});
  });
  it('come back from backups of both versions', () => {
    const data = tables({ tasks: [make('tasks', 't')], routines: [make('routines', 'r')] });
    expect(fromBackup(toBackup(data, { p: 'abc' }))).toEqual({ tables: data, photos: { p: 'abc' } });
    const first = JSON.stringify({ app: 'daylog', version: 1, tables: { tasks: { t: make('tasks', 't') } } });
    expect(fromBackup(first)).toMatchObject({ photos: {}, tables: { tasks: { t: { steps: [] } }, routines: {} } });
    expect(fromBackup('{"app":"daylog","version":1,"tables":{"tasks":[]}}')).toBeNull();
    expect(fromBackup('{"app":"other"}')).toBeNull();
  });
});

it('fills the sample with something to compare', () => {
  const list = compareTasks(efforts(sampleTables('2026-12-24', 'ko', 720)));
  expect(list.some((c) => verdict(c.ratio) === 'longer') && list.some((c) => verdict(c.ratio) === 'shorter')).toBe(true);
});
