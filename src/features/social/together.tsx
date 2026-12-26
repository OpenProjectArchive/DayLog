import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Section } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Check } from '@/components/ui/check';
import { Chip, Toggle } from '@/components/ui/controls';
import { Text } from '@/components/ui/text';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { inviteToFocus, joinHabit, leaveHabit, shareHabit, sharedOf } from '@/services/together';
import { useData } from '@/stores/data';
import { useFocus } from '@/stores/focus';
import { useSession } from '@/stores/session';
import { setSettings, useSettings } from '@/stores/settings';
import { useSocial, type Focusing, type SharedHabit } from '@/stores/social';
import { showToast } from '@/stores/ui';
import { useLayout, useTheme } from '@/theme';
import type { DateKey, Habit } from '@/types';

/** Friends whose timer has not run out. The minute tick keeps it honest without a refresh. */
export function useFocusing(): (Focusing & { left: number })[] {
  const { epoch } = useNow();
  return useSocial((s) => s.focusing)
    .map((x) => ({ ...x, left: Math.ceil((x.endsAt - epoch) / 60_000) }))
    .filter((x) => x.left > 0);
}

/** Below the timer: who is focusing now, and a way to sit down with them. */
export function FocusTogether({ onJoin }: { onJoin: (friend: Focusing) => void }) {
  const { c } = useTheme();
  const t = useT();
  const status = useSession((s) => s.status);
  const sample = useData((s) => s.sample);
  const shareFocus = useSettings((s) => s.shareFocus);
  const friends = useSocial((s) => s.friends);
  const { phase, room } = useFocus();
  const focusing = useFocusing();
  const [invited, setInvited] = useState<string[]>([]);
  const signedIn = status === 'signedIn';
  const running = phase === 'focus';

  if (!signedIn && !sample)
    return (
      <Section title={t('focusTogether')}>
        <Text variant="body" tone="ink3">
          {t(status === 'off' ? 'focusTogetherOff' : 'focusTogetherSignIn')}
        </Text>
      </Section>
    );

  const resting = friends.filter((f) => !focusing.some((x) => x.person.id === f.id));
  return (
    <Section title={t('focusTogether')} right={<Toggle label={t('shareFocus')} value={shareFocus} onChange={(on) => setSettings({ shareFocus: on })} />}>
      <Text variant="body" tone="ink3" style={{ marginBottom: 8 }}>
        {t(shareFocus ? 'shareFocusOn' : 'shareFocusOff')}
      </Text>
      {focusing.map((x) => {
        const together = running && x.room === room;
        return (
          <View key={x.person.id} style={[styles.person, { borderBottomColor: c.line }]}>
            <Avatar name={x.person.name} color={x.person.color} size={36} />
            <View style={{ flex: 1 }}>
              <Text variant="bodyMedium">{x.person.name}</Text>
              <Text variant="small" tone={together ? 'accent' : 'ink3'} tabular>
                {t(together ? 'togetherNow' : 'focusingNow', { count: x.left })}
              </Text>
            </View>
            {phase === 'idle' && <Button small label={t('joinFocus')} onPress={() => onJoin(x)} />}
          </View>
        );
      })}
      {focusing.length === 0 && (
        <Text variant="body" tone="ink2">
          {t(friends.length ? 'nobodyFocusing' : 'noFriends')}
        </Text>
      )}
      {signedIn && running && shareFocus && resting.length > 0 && (
        <View style={styles.wrap}>
          {resting.map((f) => (
            <Chip
              key={f.id}
              icon={invited.includes(f.id) ? 'check' : 'bell'}
              label={t(invited.includes(f.id) ? 'invited' : 'inviteFocus', { name: f.name })}
              selected={invited.includes(f.id)}
              onPress={
                invited.includes(f.id)
                  ? undefined
                  : () => {
                      setInvited([...invited, f.id]);
                      void inviteToFocus(f.id);
                    }
              }
            />
          ))}
        </View>
      )}
    </Section>
  );
}

/** Habits friends asked you to keep with them. */
export function HabitInvites() {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const shared = useSocial((s) => s.shared);
  const invites = shared.filter((k) => k.members.some((m) => m.me && !m.joined));
  const answer = async (job: Promise<boolean>) => {
    if (!(await job)) showToast(t('request_error'));
  };
  return invites.map((k) => {
    const owner = k.members.find((m) => m.person.id === k.owner)?.person;
    return (
      <View key={k.id} style={[styles.person, { borderBottomColor: c.line }]}>
        {owner && <Avatar name={owner.name} color={owner.color} size={36} />}
        <View style={{ flex: 1 }}>
          <Text variant="bodyMedium">{k.title}</Text>
          <Text variant="small" tone="ink3">
            {t('habitInvite', { name: owner?.name ?? '', days: f.weekdays(k.weekdays) })}
          </Text>
        </View>
        <Button small label={t('keepTogether')} onPress={() => void answer(joinHabit(k))} />
        <Button small kind="plain" label={t('decline')} onPress={() => void answer(leaveHabit(k))} />
      </View>
    );
  });
}

/** The others' past week under your own, column for column. */
export function HabitFriends({ habit, week, gap }: { habit: Habit; week: DateKey[]; gap: number }) {
  const { cat } = useTheme();
  const t = useT();
  const { isPhone } = useLayout();
  const shared = useSocial((s) => sharedOf(habit, s.shared));
  if (!shared) return null;
  return (
    <View style={{ gap: 8 }}>
      {shared.members
        .filter((m) => !m.me)
        .map((m) => {
          const kept = week.filter((d) => m.days.includes(d)).length;
          return (
            <View
              key={m.person.id}
              accessible
              accessibilityLabel={`${m.person.name}, ${m.joined ? t('doneOf', { done: kept, total: week.length }) : t('waiting')}`}
              style={{ flexDirection: isPhone ? 'row-reverse' : 'row', alignItems: 'center', gap: 14 }}>
              <View style={styles.name}>
                <Avatar name={m.person.name} color={m.person.color} size={24} />
                <Text variant="small" tone="ink2" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {m.person.name}
                </Text>
              </View>
              {m.joined ? (
                <View style={{ flexDirection: 'row', gap }}>
                  {week.map((d) => (
                    <View key={d} style={styles.cell}>
                      <Check quiet done={m.days.includes(d)} color={cat(m.person.color)} size={18} />
                    </View>
                  ))}
                </View>
              ) : (
                <Text variant="small" tone="ink3">
                  {t('waiting')}
                </Text>
              )}
            </View>
          );
        })}
    </View>
  );
}

/** In the habit's sheet: ask friends to keep it too, or stop. */
export function ShareHabit({ habit }: { habit: Habit }) {
  const { c } = useTheme();
  const t = useT();
  const signedIn = useSession((s) => s.status === 'signedIn');
  const userId = useSession((s) => s.userId);
  const friends = useSocial((s) => s.friends);
  const shared: SharedHabit | undefined = useSocial((s) => sharedOf(habit, s.shared));
  const [busy, setBusy] = useState(false);
  if (!shared && (!signedIn || !friends.length)) return null;

  const others = friends.filter((f) => !shared?.members.some((m) => m.person.id === f.id));
  const mayAsk = signedIn && (!shared || shared.owner === userId);
  const run = async (job: () => Promise<boolean>) => {
    setBusy(true);
    if (!(await job())) showToast(t('request_error'));
    setBusy(false);
  };

  return (
    <View style={{ gap: 9 }}>
      <Text variant="smallStrong" tone="ink2">
        {t('habitTogether')}
      </Text>
      <Text variant="small" tone="ink3">
        {t('habitTogetherHint')}
      </Text>
      <View style={styles.wrap}>
        {shared?.members
          .filter((m) => !m.me)
          .map((m) => (
            <View key={m.person.id} style={[styles.with, { backgroundColor: c.sunken }]}>
              <Avatar name={m.person.name} color={m.person.color} size={22} />
              <Text variant="smallStrong">{m.person.name}</Text>
              {!m.joined && (
                <Text variant="small" tone="ink3">
                  {t('waiting')}
                </Text>
              )}
            </View>
          ))}
        {mayAsk &&
          others.map((f) => (
            <Chip
              key={f.id}
              icon="plus"
              label={f.name}
              onPress={
                busy
                  ? undefined
                  : () => {
                      haptic.tick();
                      void run(() => shareHabit(habit, [f.id]));
                    }
              }
            />
          ))}
      </View>
      {shared && signedIn && (
        <Button
          small
          kind="danger"
          busy={busy}
          label={t(shared.owner === userId ? 'endTogether' : 'leaveTogether')}
          onPress={() => void run(() => leaveHabit(shared))}
          style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderBottomWidth: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  name: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  with: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 34, paddingLeft: 6, paddingRight: 11, borderRadius: 9 },
  cell: { width: 26, alignItems: 'center' },
});
