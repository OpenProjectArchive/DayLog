import type { Focusing, Friend, SharedHabit } from '@/stores/social';
import type { CategoryColor } from '@/theme/tokens';
import type { Collections, CollectionName, DateKey, Minutes, Mood, Recurrence, Synced, Tables } from '@/types';

import { range, addDays, dateAt, nowMinutes, weekdayOf } from './date';
import { habitLogId, occurrenceId } from './day';
import { SLOTS, type Strip } from './strip';

type Lang = 'ko' | 'en';
type Line = readonly [string, string];

/** Small seeded generator, so the sample looks the same all day. */
function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const past: Record<string, Line[]> = {
  'cat-research': [
    ['관련 연구 세 편 읽기', 'Read three related papers'],
    ['실험 로그 확인', 'Check experiment logs'],
    ['그림 2 다시 그리기', 'Redraw figure 2'],
    ['데이터 전처리 코드 고치기', 'Fix the preprocessing code'],
    ['서론 문단 고쳐 쓰기', 'Rewrite the introduction'],
    ['기준 모델 다시 돌리기', 'Rerun the baseline'],
  ],
  'cat-study': [
    ['통계 강의 듣기', 'Watch the statistics lecture'],
    ['영어 발표 연습', 'Practise the English talk'],
    ['과제 문제 풀이', 'Work through the problem set'],
  ],
  'cat-exercise': [
    ['강변 달리기', 'Run by the river'],
    ['스트레칭', 'Stretching'],
    ['근력 운동', 'Strength training'],
  ],
  'cat-personal': [
    ['장보기', 'Groceries'],
    ['엄마에게 전화', 'Call mum'],
    ['방 정리', 'Tidy the room'],
    ['친구와 저녁', 'Dinner with a friend'],
  ],
};

/** How long some of these really take, against their plan. */
const pace: Record<string, number> = {
  'Read three related papers': 1.45,
  'Rewrite the introduction': 1.3,
  'Check experiment logs': 0.65,
  'Work through the problem set': 1.2,
};

const good: Line[] = [
  ['막혔던 코드가 드디어 돌아갔다.', 'The code I was stuck on finally ran.'],
  ['점심에 오래 걸었더니 오후가 가벼웠다.', 'A long walk at lunch made the afternoon light.'],
  ['미팅에서 그림이 이해하기 쉽다는 말을 들었다.', 'Someone in the meeting said the figure was easy to follow.'],
  ['아침 두 시간을 온전히 글쓰기에 썼다.', 'Two whole morning hours went to writing.'],
];
const hard: Line[] = [
  ['오후 내내 메일에 끌려다녔다.', 'Email ran my whole afternoon.'],
  ['잠이 부족해서 집중이 짧았다.', 'Too little sleep, short attention.'],
  ['', ''],
  ['할 일을 너무 많이 잡았다.', 'I planned too much.'],
];

/** Three months of a graduate student's days, laid out around today. */
export function sampleTables(today: DateKey, language: Lang, now: Minutes = nowMinutes()): Tables {
  const say = (line: Line) => line[language === 'ko' ? 0 : 1];
  const rnd = random(Number(today.replaceAll('-', '')));
  const chance = (p: number) => rnd() < p;
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!;
  const at = dateAt(today, 0).toISOString();

  const tables: Tables = {
    categories: {}, tasks: {}, occurrences: {}, goals: {}, milestones: {},
    habits: {}, habitLogs: {}, focusSessions: {}, reflections: {}, routines: {},
  };
  const put = <K extends CollectionName>(name: K, id: string, body: Omit<Collections[K], keyof Synced>) => {
    (tables[name] as Record<string, unknown>)[id] = { ...body, id, updatedAt: at, deletedAt: null };
  };

  const categories: [string, Line, CategoryColor, 'friends' | 'private'][] = [
    ['cat-research', ['연구', 'Research'], 'lilac', 'friends'],
    ['cat-study', ['공부', 'Study'], 'butter', 'friends'],
    ['cat-exercise', ['운동', 'Exercise'], 'mint', 'friends'],
    ['cat-personal', ['개인', 'Personal'], 'peach', 'private'],
  ];
  categories.forEach(([id, name, color, visibility], i) =>
    put('categories', id, { name: say(name), color, order: i + 1, visibility }),
  );

  let count = 0;
  const task = (
    title: Line,
    categoryId: string,
    date: DateKey,
    start: Minutes | null,
    options: { duration?: Minutes; doneAt?: string | null; goalId?: string; reminder?: Minutes; recurrence?: Recurrence; note?: Line; steps?: Line[] } = {},
  ) => {
    const id = `sample-task-${++count}`;
    const steps = (options.steps ?? []).map((line, i) => ({ id: `${id}-${i}`, title: say(line) }));
    put('tasks', id, {
      title: say(title),
      note: options.note ? say(options.note) : '',
      categoryId,
      goalId: options.goalId ?? null,
      date,
      start,
      duration: options.duration ?? 60,
      doneAt: options.doneAt ?? null,
      recurrence: options.recurrence ?? null,
      reminder: options.reminder ?? null,
      steps,
      stepsDone: steps.slice(0, options.doneAt ? steps.length : 1).map((s) => s.id),
      order: count,
    });
    return id;
  };
  const stampAt = (date: DateKey, minutes: Minutes) => dateAt(date, minutes).toISOString();

  // Goals
  put('goals', 'sample-goal-paper', {
    title: say(['학회 논문 제출', 'Submit the conference paper']),
    why: say(['졸업 논문의 첫 장이 될 연구라서', 'It becomes the first chapter of my thesis']),
    color: 'lilac', categoryId: 'cat-research', startDate: addDays(today, -46), dueDate: addDays(today, 38), order: 1,
  });
  put('goals', 'sample-goal-run', {
    title: say(['10km 쉬지 않고 달리기', 'Run 10 km without stopping']),
    why: say(['오래 앉아 있는 날에도 몸이 가벼웠으면 해서', 'So long days at a desk feel lighter']),
    color: 'mint', categoryId: 'cat-exercise', startDate: addDays(today, -30), dueDate: addDays(today, 24), order: 2,
  });
  const steps: [string, Line, number, boolean][] = [
    ['sample-goal-paper', ['관련 연구 정리', 'Survey related work'], -34, true],
    ['sample-goal-paper', ['실험 설계 확정', 'Settle the experiment design'], -22, true],
    ['sample-goal-paper', ['본 실험 돌리기', 'Run the main experiment'], -6, true],
    ['sample-goal-paper', ['결과 정리와 그림', 'Results and figures'], 6, false],
    ['sample-goal-paper', ['초고 완성', 'Full draft'], 20, false],
    ['sample-goal-paper', ['교수님 검토 반영', 'Work in the advisor’s comments'], 32, false],
    ['sample-goal-run', ['3km', '3 km'], -20, true],
    ['sample-goal-run', ['5km', '5 km'], -5, true],
    ['sample-goal-run', ['7km', '7 km'], 9, false],
    ['sample-goal-run', ['10km', '10 km'], 23, false],
  ];
  steps.forEach(([goalId, title, day, done], i) =>
    put('milestones', `sample-step-${i}`, {
      goalId, title: say(title), dueDate: addDays(today, day), doneAt: done ? stampAt(addDays(today, day), 1080) : null, order: i + 1,
    }),
  );

  // Habits
  const start = addDays(today, -118);
  put('habits', 'sample-habit-walk', { title: say(['10분 산책', 'A ten-minute walk']), color: 'mint', weekdays: [0, 1, 2, 3, 4, 5, 6], target: 1, startDate: start, order: 1, sharedId: 'sample-shared-walk' });
  put('habits', 'sample-habit-water', { title: say(['물 네 잔', 'Four glasses of water']), color: 'sky', weekdays: [0, 1, 2, 3, 4, 5, 6], target: 4, startDate: start, order: 2, sharedId: null });
  put('habits', 'sample-habit-read', { title: say(['논문 한 편', 'One paper']), color: 'lilac', weekdays: [1, 2, 3, 4, 5], target: 1, startDate: start, order: 3, sharedId: null });

  const planning = task(['내일 계획 세우기', 'Plan tomorrow'], 'cat-personal', start, 1290, {
    duration: 15, recurrence: { freq: 'daily', interval: 1, weekdays: [], until: null },
  });

  // The past
  for (let back = 118; back >= 1; back--) {
    const date = addDays(today, -back);
    const weekend = [0, 6].includes(weekdayOf(date));
    const warm = 0.55 + 0.35 * (1 - back / 118);
    const log = (habitId: string, n: number) => n > 0 && put('habitLogs', habitLogId(habitId, date), { habitId, date, count: n });
    log('sample-habit-walk', chance(warm) ? 1 : 0);
    log('sample-habit-water', back < 6 || chance(warm) ? 4 : Math.floor(rnd() * 4));
    if (!weekend) log('sample-habit-read', chance(warm - 0.1) ? 1 : 0);

    if (chance(warm - 0.05))
      put('occurrences', occurrenceId(planning, date), { taskId: planning, date, doneAt: stampAt(date, 1290 + Math.floor(rnd() * 30)), skipped: false, start: null, duration: null, stepsDone: [] });

    let clock = 540 + Math.floor(rnd() * 4) * 30;
    const amount = (weekend ? 1 : 3) + Math.floor(rnd() * 2);
    for (let i = 0; i < amount; i++) {
      const id = weekend ? pick(['cat-personal', 'cat-exercise', 'cat-study']) : pick(['cat-research', 'cat-research', 'cat-study', 'cat-exercise', 'cat-personal']);
      const duration = pick([30, 60, 60, 90]);
      const title = pick(past[id]!);
      const taskId = task(title, id, date, clock, { duration, doneAt: stampAt(date, clock + duration - 5) });
      if ((id === 'cat-research' || id === 'cat-study') && chance(0.75))
        put('focusSessions', `sample-focus-${back}-${i}`, {
          taskId, label: say(title), date, startedAt: stampAt(date, clock),
          seconds: Math.round(duration * (pace[title[1]] ?? 1) * (0.9 + rnd() * 0.2)) * 60,
        });
      clock += duration + pick([30, 60, 90]);
    }
    if (back <= 40 && chance(0.72)) {
      const mood = Math.min(5, 2 + Math.floor(rnd() * 4)) as Mood;
      put('reflections', date, { date, mood, good: say(pick(good)), hard: say(pick(hard)), tomorrow: '', tomorrowTaskId: null, photo: null });
    }
  }

  // Routines
  const routine = (id: string, title: Line, order: number, list: [Line, string, Minutes | null, Minutes][]) =>
    put('routines', id, {
      title: say(title), order,
      items: list.map(([name, categoryId, from, duration], i) => ({ id: `${id}-${i}`, title: say(name), categoryId, start: from, duration })),
    });
  routine('sample-routine-morning', ['아침 루틴', 'Morning routine'], 1, [
    [['침대 정리', 'Make the bed'], 'cat-personal', 420, 10],
    [['스트레칭', 'Stretching'], 'cat-exercise', 430, 15],
    [['오늘 할 일 고르기', 'Choose today’s work'], 'cat-personal', 450, 10],
  ]);
  routine('sample-routine-lab', ['실험하는 날', 'Experiment day'], 2, [
    [['장비 예열', 'Warm up the equipment'], 'cat-research', 540, 30],
    [['본 실험', 'Main experiment'], 'cat-research', 570, 180],
    [['로그 백업', 'Back up the logs'], 'cat-research', 780, 20],
    [['실험 노트 쓰기', 'Write the lab notes'], 'cat-research', null, 30],
  ]);

  // Left over from the last two days
  task(['참고문헌 형식 맞추기', 'Tidy the reference list'], 'cat-research', addDays(today, -1), null, { goalId: 'sample-goal-paper', duration: 45 });
  task(['러닝화 주문', 'Order running shoes'], 'cat-personal', addDays(today, -2), null, { duration: 30 });

  // Today
  const plan: [Line, string, Minutes, Minutes, { goalId?: string; reminder?: Minutes; note?: Line; steps?: Line[] }?][] = [
    [['초안 2장 다듬기', 'Polish chapter 2 of the draft'], 'cat-research', 540, 75, { goalId: 'sample-goal-paper' }],
    [['지도교수 미팅', 'Meet with my advisor'], 'cat-research', 630, 60, { reminder: 10, note: ['그림 3 두 가지 버전 가져가기', 'Bring both versions of figure 3'] }],
    [['실험 결과 정리', 'Write up the results'], 'cat-research', 810, 90, { goalId: 'sample-goal-paper', steps: [['표 1 숫자 확인', 'Check the numbers in table 1'], ['그림 4 설명 쓰기', 'Write the caption for figure 4'], ['남은 질문 적어 두기', 'Note the open questions']] }],
    [['통계 과제 3번', 'Statistics problem 3'], 'cat-study', 930, 60],
    [['강변 달리기 5km', 'Run 5 km by the river'], 'cat-exercise', 1110, 45, { goalId: 'sample-goal-run' }],
  ];
  for (const [title, category, from, duration, more] of plan)
    task(title, category, today, from, { ...more, duration, doneAt: from + duration <= now ? stampAt(today, from + duration - 8) : null });
  task(['도서관 책 반납', 'Return library books'], 'cat-personal', today, null, { duration: 20, doneAt: now > 760 ? stampAt(today, 745) : null });
  task(['발표 자료 첫 장 고치기', 'Fix the first slide'], 'cat-study', today, null, { duration: 40 });
  if (now > 600) {
    put('habitLogs', habitLogId('sample-habit-walk', today), { habitId: 'sample-habit-walk', date: today, count: 1 });
    put('habitLogs', habitLogId('sample-habit-water', today), { habitId: 'sample-habit-water', date: today, count: now > 960 ? 3 : 2 });
  }
  if (now > 620)
    put('focusSessions', 'sample-focus-today', { taskId: null, label: say(['초안 2장 다듬기', 'Polish chapter 2 of the draft']), date: today, startedAt: stampAt(today, 545), seconds: 3000 });

  // What is coming
  task(['랩 세미나', 'Lab seminar'], 'cat-research', addDays(today, 1), 840, {
    duration: 90, reminder: 10, recurrence: { freq: 'weekly', interval: 1, weekdays: [weekdayOf(addDays(today, 1))], until: null },
  });
  const coming: [Line, string, number, Minutes | null, Minutes][] = [
    [['그림 3 최종본', 'Final version of figure 3'], 'cat-research', 1, 570, 90],
    [['스트레칭', 'Stretching'], 'cat-exercise', 1, 1140, 30],
    [['결과 절 초안', 'Draft the results section'], 'cat-research', 2, 540, 120],
    [['친구와 저녁', 'Dinner with a friend'], 'cat-personal', 2, 1110, 120],
    [['통계 과제 제출', 'Hand in statistics homework'], 'cat-study', 3, 1020, 30],
    [['근력 운동', 'Strength training'], 'cat-exercise', 4, 1080, 60],
    [['논의 절 구상', 'Sketch the discussion'], 'cat-research', 5, 600, 90],
    [['영어 발표 연습', 'Practise the English talk'], 'cat-study', 6, 900, 60],
    [['장보기', 'Groceries'], 'cat-personal', 6, null, 40],
    [['중간 점검 미팅', 'Mid-point check-in'], 'cat-research', 9, 660, 60],
    [['7km 달리기', 'Run 7 km'], 'cat-exercise', 9, 1080, 60],
  ];
  for (const [title, category, day, from, duration] of coming) task(title, category, addDays(today, day), from, { duration });

  return tables;
}

export function sampleFriends(today: DateKey, language: Lang, now: Minutes = nowMinutes()): Friend[] {
  const say = (line: Line) => line[language === 'ko' ? 0 : 1];
  const friend = (
    id: string,
    name: Line,
    color: CategoryColor,
    plan: [Line, CategoryColor, Minutes, Minutes][],
    cheers: Friend['cheers'],
  ): Friend => {
    const strip: Strip = { cells: Array.from({ length: SLOTS }, () => ({ color: null, done: false })), dots: [] };
    const items = plan.map(([title, tint, start, duration]) => {
      const done = start + duration <= now;
      for (let i = Math.floor(start / 30); i < (start + duration) / 30; i++) strip.cells[i] = { color: tint, done };
      if (done) strip.dots.push({ slot: Math.floor((start + duration - 5) / 30), color: tint });
      return { title: say(title), done, color: tint };
    });
    return {
      id, handle: id, name: say(name), color, cheers, mine: [],
      day: { date: today, done: items.filter((i) => i.done).length, total: items.length, strip, items },
    };
  };
  return [
    friend('sample-minji', ['민지 (예시)', 'Mina (example)'], 'pink', [
      [['아침 수영', 'Morning swim'], 'mint', 420, 60],
      [['기획안 작성', 'Write the proposal'], 'sky', 570, 120],
      [['팀 회의', 'Team meeting'], 'sky', 840, 60],
      [['도자기 수업', 'Pottery class'], 'pink', 1140, 120],
    ], { cheer: 2, heart: 1, flame: 0 }),
    friend('sample-doyun', ['도윤 (예시)', 'Theo (example)'], 'sage', [
      [['알고리즘 문제 두 개', 'Two algorithm problems'], 'butter', 600, 90],
      [['운영체제 강의', 'Operating systems lecture'], 'sage', 780, 90],
      [['코드 리뷰', 'Code review'], 'lilac', 960, 60],
      [['산책', 'A walk'], 'mint', 1260, 30],
    ], { cheer: 0, heart: 0, flame: 3 }),
  ];
}

/** One friend at work right now, and a habit kept with both. */
export function sampleTogether(today: DateKey, friends: Friend[]): { focusing: Focusing[]; shared: SharedHabit[] } {
  const [first, second] = friends;
  if (!first || !second) return { focusing: [], shared: [] };
  const week = range(addDays(today, -6), 7);
  return {
    focusing: [{ person: first, room: 'sample-room', endsAt: Date.now() + 18 * 60_000 }],
    shared: [
      {
        id: 'sample-shared-walk', owner: first.id, title: '', color: 'mint', weekdays: [0, 1, 2, 3, 4, 5, 6], target: 1,
        members: [
          { person: first, me: false, joined: true, days: week.filter((_, i) => i !== 2) },
          { person: second, me: false, joined: true, days: week.filter((_, i) => i % 3 !== 1) },
        ],
      },
    ],
  };
}
