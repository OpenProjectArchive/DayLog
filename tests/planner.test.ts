import { describe, expect, it } from 'vitest';

import { fromIcs, toIcs } from '@/lib/ics';
import { parseMany, parseTask } from '@/lib/planner/parse';
import { rebalance, spreadDates } from '@/lib/planner/rebalance';

import { make, tables } from './factory';

// 2026-12-24 is a Thursday.
const context = { today: '2026-12-24', categories: ['연구', '업무', '운동'] };
const parse = (text: string) => parseTask(text, context);

describe('sentence parsing', () => {
  it.each([
    ['내일 오후 3시 지도교수 미팅 1시간 #연구', { title: '지도교수 미팅', date: '2026-12-25', start: 900, duration: 60, category: '연구' }],
    ['다음주 화요일 오전 10시 반 병원 예약', { title: '병원 예약', date: '2026-12-29', start: 630 }],
    ['12월 30일 논문 초고 제출', { title: '논문 초고 제출', date: '2026-12-30', start: null }],
    ['1월 3일 가족 식사', { title: '가족 식사', date: '2027-01-03' }],
    ['오늘 9시~11시 실험', { title: '실험', date: '2026-12-24', start: 540, duration: 120 }],
    ['오후 2시부터 4시까지 코드 리뷰', { title: '코드 리뷰', start: 840, duration: 120 }],
    ['운동하기 30분', { title: '운동하기', date: null, duration: 30, category: '운동' }],
    ['3일 뒤 세미나 준비', { title: '세미나 준비', date: '2026-12-27' }],
    ['금요일 저녁 7시 저녁 약속', { title: '저녁 약속', date: '2026-12-25', start: 1140 }],
    ['내일 3시 회의 10분 전 알림', { title: '회의', date: '2026-12-25', start: 900, reminder: 10 }],
    ['Lab meeting tomorrow at 3pm for 1 hour', { title: 'Lab meeting', date: '2026-12-25', start: 900, duration: 60 }],
    ['Submit report by next Friday', { title: 'Submit report', date: '2027-01-01' }],
    ['gym 7-8pm', { title: 'gym', start: 1140, duration: 60 }],
    ['Dentist Jan 5 9:30am', { title: 'Dentist', date: '2027-01-05', start: 570 }],
  ])('%s', (text, expected) => {
    expect(parse(text)).toMatchObject(expected);
  });

  it('reads repeating rules', () => {
    expect(parse('매일 아침 7시 물 마시기')).toMatchObject({
      title: '물 마시기', start: 420, date: '2026-12-24', recurrence: { freq: 'daily' },
    });
    expect(parse('매주 월,수 오후 6시 필라테스')).toMatchObject({
      title: '필라테스', date: '2026-12-28', recurrence: { freq: 'weekly', weekdays: [1, 3] },
    });
    expect(parse('평일 9시 스탠드업')).toMatchObject({ recurrence: { weekdays: [1, 2, 3, 4, 5] }, start: 540 });
    expect(parse('매월 1일 월세 이체')).toMatchObject({ title: '월세 이체', date: '2027-01-01', recurrence: { freq: 'monthly' } });
    expect(parse('Team sync every Tuesday and Thursday 10am')).toMatchObject({
      title: 'Team sync', recurrence: { weekdays: [2, 4] }, start: 600,
    });
  });

  it('leaves ordinary titles alone', () => {
    for (const title of ['시간표 정리', '3분기 보고서 작성', '일기 쓰기', '토익 단어 외우기', '분석 코드 정리', 'Read chapter 7'])
      expect(parse(title)).toMatchObject({ title, date: null, start: null, duration: null, recurrence: null });
  });

  it('ignores impossible dates', () => {
    expect(parse('2월 30일 확인').date).toBeNull();
  });

  it('splits lines and carries the date down', () => {
    const many = parseMany('- 내일 10시 회의\n- 자료 정리\n- 토요일 등산', context);
    expect(many.map((p) => [p.title, p.date])).toEqual([
      ['회의', '2026-12-25'], ['자료 정리', '2026-12-25'], ['등산', '2026-12-26'],
    ]);
  });
});

describe('rebalancing', () => {
  const base = { events: [], today: '2026-12-24', now: 600, dayStart: 540, dayEnd: 1080, capacity: 240 };
  const task = (id: string, patch = {}) => make('tasks', id, patch);

  it('puts overdue work in free time without overlapping anything', () => {
    const { moves } = rebalance({
      ...base,
      tables: tables({ tasks: [task('fixed', { start: 660 }), task('old', { date: '2026-12-22' }), task('loose')] }),
    });
    expect(moves.map((m) => [m.item.task.id, m.toDate, m.toStart, m.reason])).toEqual([
      ['old', '2026-12-24', 720, 'overdue'],
      ['loose', '2026-12-24', 795, 'unscheduled'],
    ]);
  });
  it('spills to later days once a day is full', () => {
    const { moves } = rebalance({
      ...base,
      tables: tables({ tasks: ['a', 'b', 'c'].map((id) => task(id, { duration: 120 })) }),
    });
    expect(moves.map((m) => [m.toDate, m.reason])).toEqual([
      ['2026-12-24', 'unscheduled'], ['2026-12-24', 'unscheduled'], ['2026-12-25', 'overloaded'],
    ]);
  });
  it('serves the closest goal deadline first and works around calendar events', () => {
    const { moves } = rebalance({
      ...base,
      events: [{ id: 'e', title: '', date: '2026-12-24', start: 600, duration: 120, source: '' }],
      tables: tables({
        goals: [make('goals', 'g', { dueDate: '2026-12-26' })],
        tasks: [task('a', { date: '2026-12-20' }), task('b', { date: '2026-12-22', goalId: 'g' })],
      }),
    });
    expect(moves.map((m) => m.item.task.id)).toEqual(['b', 'a']);
    expect(moves[0]!.toStart).toBe(720);
  });
  it('reports work that fits nowhere', () => {
    const { moves, unplaced } = rebalance({ ...base, tables: tables({ tasks: [task('huge', { duration: 900 })] }) });
    expect(moves).toHaveLength(0);
    expect(unplaced.map((i) => i.task.id)).toEqual(['huge']);
  });
  it('spreads steps evenly up to the deadline', () => {
    expect(spreadDates('2026-12-24', '2027-01-03', 2)).toEqual(['2026-12-29', '2027-01-03']);
  });
});

describe('calendar files', () => {
  it('survives a round trip, long Korean titles and all', () => {
    const title = '한국전자공학회 추계학술대회 발표 자료 준비, 그리고 리허설; 최종 점검까지';
    const ics = toIcs([make('tasks', 'a', { title, start: 840, duration: 90 }), make('tasks', 'b', { title: '종일' })], {});
    for (const line of ics.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(fromIcs(ics, 'x')).toMatchObject([
      { title, date: '2026-12-24', start: 840, duration: 90 },
      { title: '종일', date: '2026-12-24', start: null },
    ]);
  });
  it('ignores alarms nested inside an event', () => {
    const ics = 'BEGIN:VEVENT\nUID:1\nDTSTART:20261224T090000\nDTEND:20261224T100000\nSUMMARY:Real\nBEGIN:VALARM\nSUMMARY:Alarm\nEND:VALARM\nEND:VEVENT';
    expect(fromIcs(ics, 'x')).toMatchObject([{ title: 'Real', start: 540, duration: 60 }]);
  });
});
