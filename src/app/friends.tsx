import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { DayStrip } from '@/components/day-strip';
import { Screen, Section } from '@/components/screen';
import { Button, IconButton } from '@/components/ui/button';
import { Empty, Toggle } from '@/components/ui/controls';
import { Check } from '@/components/ui/check';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { HabitInvites, useFocusing } from '@/features/social/together';
import { haptic } from '@/hooks/haptics';
import { useNow } from '@/hooks/use-now';
import { useFormat, useT } from '@/i18n';
import { alive, byOrder } from '@/lib/day';
import { acceptFriend, removeFriend, shareableDay, toggleCheer } from '@/services/social';
import { update, useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { setSettings, useSettings } from '@/stores/settings';
import { cheerKinds, useSocial, type CheerKind, type Friend } from '@/stores/social';
import { openSheet } from '@/stores/ui';
import { motion, useLayout, useTheme, withAlpha } from '@/theme';

export default function FriendsScreen() {
  const { c } = useTheme();
  const t = useT();
  const f = useFormat();
  const { isPhone } = useLayout();
  const { friends, requests, activity, received, state } = useSocial();
  const status = useSession((s) => s.status);
  const sample = useData((s) => s.sample);
  const signedIn = status === 'signedIn';

  return (
    <Screen
      title={t('friends')}
      lead={t('friendsLead')}
      actions={
        signedIn ? (
          isPhone ? (
            <IconButton name="plus" size={22} label={t('addFriend')} onPress={() => openSheet({ name: 'addFriend' })} />
          ) : (
            <Button small icon="plus" label={t('addFriend')} onPress={() => openSheet({ name: 'addFriend' })} />
          )
        ) : undefined
      }>
      {!signedIn && (
        <View style={[styles.notice, { backgroundColor: c.canvas, borderColor: c.line }]}>
          <Text variant="body" tone="ink2" style={{ flex: 1, minWidth: 220 }}>
            {sample ? t('sampleFriends') : status === 'off' ? t('friendsOff') : t('friendsSignIn')}
          </Text>
          {status === 'signedOut' && <Button small label={t('signIn')} onPress={() => openSheet({ name: 'account' })} />}
        </View>
      )}

      {received.length > 0 && (
        <View style={styles.received}>
          <Icon name={received[0]!.kind} size={18} color={c.peachInk} />
          <Text variant="bodyMedium">
            {t('cheeredYou', { names: [...new Set(received.map((r) => r.person.name))].join(', ') })}
          </Text>
        </View>
      )}

      {requests.map(({ person, direction }) => (
        <View key={person.id} style={[styles.request, { borderBottomColor: c.line }]}>
          <Avatar name={person.name} color={person.color} size={36} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyMedium">{person.name}</Text>
            <Text variant="small" tone="ink3">
              {direction === 'in' ? t('wantsToBeFriends') : t('waiting')}
            </Text>
          </View>
          {direction === 'in' && <Button small label={t('accept')} onPress={() => void acceptFriend(person.id)} />}
          <IconButton name="close" size={16} label={`${person.name}, ${t('decline')}`} onPress={() => void removeFriend(person.id)} />
        </View>
      ))}

      <HabitInvites />

      {friends.map((friend) => (
        <FriendDay key={friend.id} friend={friend} />
      ))}
      {signedIn && state === 'ready' && friends.length === 0 && (
        <Empty title={t('noFriends')} detail={t('noFriendsHint')} action={<Button icon="plus" label={t('addFriend')} onPress={() => openSheet({ name: 'addFriend' })} />} />
      )}
      {signedIn && state === 'error' && <Empty title={t('friendsError')} detail={t('friendsErrorHint')} />}

      {activity.length > 0 && (
        <Section title={t('recently')}>
          {activity.map((a) => (
            <View key={a.id} style={styles.activity}>
              <Avatar name={a.person.name} color={a.person.color} size={30} />
              <View style={{ flex: 1 }}>
                <Text variant="body">
                  {t(a.kind === 'goal' ? 'finishedGoal' : 'finishedStep', { name: a.person.name, title: a.title })}
                </Text>
                <Text variant="small" tone="ink3">
                  {[a.detail, f.ago(a.at)].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>
          ))}
        </Section>
      )}

      <Sharing />
    </Screen>
  );
}

function FriendDay({ friend }: { friend: Friend }) {
  const { c, cat } = useTheme();
  const t = useT();
  const { minutes } = useNow();
  const [open, setOpen] = useState(false);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const day = friend.day;
  const focusing = useFocusing().find((x) => x.person.id === friend.id);

  return (
    <View style={[styles.friend, { borderTopColor: c.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={{ gap: 14, borderRadius: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={friend.name} color={friend.color} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{friend.name}</Text>
            {focusing && (
              <Text variant="small" tone="accent" tabular>
                {t('focusingNow', { count: focusing.left })}
              </Text>
            )}
            <Text variant="small" tone="ink3">
              {day ? (day.total ? t('doneOf', { done: day.done, total: day.total }) : t('nothingPlanned')) : t('notSharedToday')}
            </Text>
          </View>
          <Icon name={open ? 'down' : 'right'} size={16} color={c.ink3} />
        </View>
        {day && <DayStrip strip={day.strip} height={36} now={minutes} label={t('doneOf', { done: day.done, total: day.total })} />}
      </Pressable>
      {open && (
        <View style={{ gap: 9 }}>
          {day?.items.map((item, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Check quiet done={item.done} color={cat(item.color)} size={18} />
              <Text variant="body" tone={item.done ? 'ink3' : 'ink'}>
                {item.title}
              </Text>
            </View>
          ))}
          {signedIn && (
            <Button small kind="danger" label={t('removeFriend')} onPress={() => void removeFriend(friend.id)} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
          )}
        </View>
      )}
      {day && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {cheerKinds.map((kind) => (
            <Cheer key={kind} kind={kind} count={friend.cheers[kind]} on={friend.mine.includes(kind)} name={friend.name} onPress={() => void toggleCheer(friend.id, kind)} />
          ))}
        </View>
      )}
    </View>
  );
}

function Cheer({ kind, count, on, name, onPress }: { kind: CheerKind; count: number; on: boolean; name: string; onPress: () => void }) {
  const { c, cat } = useTheme();
  const t = useT();
  const color = { cheer: cat('amber'), heart: cat('rose'), flame: cat('coral') }[kind];
  const pop = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: pop.get() }, { translateY: (pop.get() - 1) * -10 }],
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t(`cheer_${kind}`)}, ${name}`}
      accessibilityState={{ selected: on }}
      aria-pressed={on}
      onPress={() => {
        haptic.tick();
        if (!on) pop.set(withSequence(withTiming(1.35, { duration: 110 }), withSpring(1, motion.snappy)));
        onPress();
      }}
      style={({ hovered }) => [
        styles.cheer,
        { borderColor: on ? withAlpha(color, 0.55) : c.line, backgroundColor: on ? withAlpha(color, 0.12) : hovered ? c.hover : 'transparent' },
      ]}>
      <Animated.View style={style}>
        <Icon name={kind} size={18} color={on ? color : c.ink3} weight={on ? 2 : 1.6} />
      </Animated.View>
      <Text variant="smallStrong" tone={on ? 'ink' : 'ink3'} tabular>
        {count || t(`cheer_${kind}`)}
      </Text>
    </Pressable>
  );
}

/** What friends can see, decided per category and shown exactly as they will see it. */
function Sharing() {
  const { c, cat } = useTheme();
  const t = useT();
  const { today, minutes } = useNow();
  const shareDay = useSettings((s) => s.shareDay);
  const tables = useData((s) => s.tables);
  const categories = alive(tables.categories).sort(byOrder);
  const day = shareableDay(today);

  return (
    <Section title={t('sharing')} right={<Toggle label={t('shareMyDay')} value={shareDay} onChange={(on) => setSettings({ shareDay: on })} />}>
      <Text variant="body" tone="ink3">
        {shareDay ? t('sharingOn') : t('sharingOff')}
      </Text>
      {shareDay && (
        <>
          <View style={{ marginTop: 16, marginBottom: 6 }}>
            <DayStrip strip={day.strip} height={36} now={minutes} label={t('doneOf', { done: day.done, total: day.total })} />
          </View>
          {categories.map((k) => (
            <View key={k.id} style={[styles.category, { borderBottomColor: c.line }]}>
              <View style={{ width: 10, height: 10, borderRadius: 3.5, backgroundColor: cat(k.color) }} />
              <Text variant="bodyMedium" style={{ flex: 1 }}>
                {k.name}
              </Text>
              <Text variant="small" tone="ink3">
                {k.visibility === 'friends' ? t('visibleToFriends') : t('onlyMe')}
              </Text>
              <Toggle
                label={`${k.name}, ${t('visibleToFriends')}`}
                value={k.visibility === 'friends'}
                onChange={(on) => update('categories', k.id, { visibility: on ? 'friends' : 'private' })}
              />
            </View>
          ))}
        </>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14, borderWidth: 1, borderRadius: 12, padding: 16, marginBottom: 14 },
  received: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, marginBottom: 6 },
  request: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderBottomWidth: 1 },
  friend: { borderTopWidth: 1, paddingVertical: 20, gap: 14 },
  cheer: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 9, borderWidth: 1 },
  activity: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 54 },
  category: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: 1 },
});
