import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Avatar } from '@/components/avatar';
import { Logo, LogoMark } from '@/components/logo';
import { Button, IconButton } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { MonthPicker } from '@/features/calendar/month-picker';
import { haptic } from '@/hooks/haptics';
import { useT, type Key } from '@/i18n';
import { todayKey } from '@/lib/date';
import { alive } from '@/lib/day';
import { useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { useSettings } from '@/stores/settings';
import { useSocial, waitingForMe } from '@/stores/social';
import { startOver } from '@/stores/start';
import { openSheet, setDate, useUi } from '@/stores/ui';
import { motion, radius, useInsets, useTheme } from '@/theme';

type Item = { href: Href & string; icon: IconName; label: Key };

export const main: Item[] = [
  { href: '/', icon: 'today', label: 'today' },
  { href: '/calendar', icon: 'calendar', label: 'calendar' },
  { href: '/goals', icon: 'goal', label: 'goals' },
  { href: '/habits', icon: 'habit', label: 'habits' },
  { href: '/focus', icon: 'focus', label: 'focus' },
  { href: '/planner', icon: 'planner', label: 'planner' },
  { href: '/journal', icon: 'journal', label: 'journal' },
  { href: '/insights', icon: 'insights', label: 'insights' },
  { href: '/friends', icon: 'friends', label: 'friends' },
];

const tabs: (Item & { also?: string[] })[] = [
  { href: '/', icon: 'today', label: 'today' },
  { href: '/calendar', icon: 'calendar', label: 'calendar' },
  { href: '/goals', icon: 'goal', label: 'goals', also: ['/habits'] },
  { href: '/friends', icon: 'friends', label: 'friends' },
  { href: '/me', icon: 'user', label: 'me', also: ['/insights', '/journal', '/focus', '/planner', '/settings', '/search', '/review'] },
];

/** Going to Today always means today, wherever the calendar was left. */
function useGo() {
  const router = useRouter();
  const pathname = usePathname();
  return (href: Href & string) => {
    if (href === '/' && pathname === '/') setDate(todayKey());
    router.navigate(href);
  };
}

export function Sidebar() {
  const { c, accent } = useTheme();
  const t = useT();
  const go = useGo();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useInsets();
  const date = useUi((s) => s.date);
  const tasks = useData((s) => s.tables.tasks);
  const sample = useData((s) => s.sample);
  const { name, avatarColor } = useSettings();
  const email = useSession((s) => s.email);
  const requests = useSocial(waitingForMe);
  const planned = new Set(alive(tasks).flatMap((task) => (task.date && !task.recurrence ? [task.date] : [])));

  return (
    <View
      role="navigation"
      aria-label={t('mainMenu')}
      style={[styles.sidebar, { backgroundColor: c.canvas, borderRightColor: c.line, paddingTop: 26 + insets.top }]}>
      <View style={styles.brand}>
        <View style={{ flex: 1 }}>
          <Logo />
        </View>
        <IconButton name="search" size={18} label={t('search')} active={pathname === '/search'} onPress={() => router.navigate('/search')} />
      </View>
      <View style={{ gap: 1 }}>
        {main.map((item) => {
          const active = pathname === item.href || (item.href === '/insights' && pathname === '/review');
          return (
            <Pressable
              key={item.href}
              accessibilityRole="link"
              aria-current={active ? 'page' : undefined}
              onPress={() => go(item.href)}
              style={({ hovered }) => [styles.link, (active || hovered) && { backgroundColor: active ? accent.soft : c.hover }]}>
              <Icon name={item.icon} size={19} color={active ? accent.strong : c.ink2} weight={active ? 1.9 : 1.6} />
              <Text variant={active ? 'bodyStrong' : 'bodyMedium'} style={{ flex: 1, color: active ? accent.strong : c.ink2 }}>
                {t(item.label)}
              </Text>
              {item.href === '/friends' && requests > 0 && <Badge count={requests} />}
            </Pressable>
          );
        })}
      </View>

      <View style={{ flex: 1, minHeight: 16 }} />

      {sample ? (
        <SampleNotice />
      ) : (
        <View style={{ marginBottom: 10 }}>
          <MonthPicker
            value={date}
            cell={31}
            marked={(d) => planned.has(d)}
            onChange={(d) => {
              setDate(d);
              if (pathname !== '/' && pathname !== '/calendar') router.navigate('/');
            }}
          />
        </View>
      )}

      <Pressable
        accessibilityRole="link"
        accessibilityLabel={t('settings')}
        aria-current={pathname === '/settings' ? 'page' : undefined}
        onPress={() => router.navigate('/settings')}
        style={({ hovered }) => [styles.profile, { borderTopColor: c.line }, hovered && { opacity: 0.75 }]}>
        <Avatar name={name || email || 'D'} color={avatarColor} size={34} />
        <View style={{ flex: 1 }}>
          <Text variant="smallStrong" numberOfLines={1}>
            {name || t('noName')}
          </Text>
          <Text variant="micro" tone="ink3" numberOfLines={1}>
            {email ?? t('onThisDevice')}
          </Text>
        </View>
        <Icon name="settings" size={18} color={c.ink3} />
      </Pressable>
    </View>
  );
}

export function SampleNotice() {
  const { c } = useTheme();
  const t = useT();
  return (
    <View style={[styles.sample, { borderColor: c.line, backgroundColor: c.surface }]}>
      <Text variant="small" tone="ink2">
        {t('sampleNotice')}
      </Text>
      <Button small kind="secondary" label={t('startOwn')} onPress={startOver} />
    </View>
  );
}

function Badge({ count }: { count: number }) {
  const { accent } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: accent.strong }]}>
      <Text variant="micro" tone="onAccent" tabular>
        {count}
      </Text>
    </View>
  );
}

/** Tablets and narrow windows: icons only, names on hover. */
export function Rail() {
  const { c, accent } = useTheme();
  const t = useT();
  const go = useGo();
  const pathname = usePathname();
  const insets = useInsets();
  const items: Item[] = [...main, { href: '/search', icon: 'search', label: 'search' }, { href: '/settings', icon: 'settings', label: 'settings' }];
  return (
    <View
      role="navigation"
      aria-label={t('mainMenu')}
      style={[styles.rail, { backgroundColor: c.canvas, borderRightColor: c.line, paddingTop: 24 + insets.top }]}>
      <LogoMark size={28} />
      <View style={{ height: 14 }} />
      {items.map((item) => {
        const active = pathname === item.href || (item.href === '/insights' && pathname === '/review');
        return (
          <Pressable
            key={item.href}
            accessibilityRole="link"
            accessibilityLabel={t(item.label)}
            aria-current={active ? 'page' : undefined}
            onPress={() => go(item.href)}
            style={({ hovered }) => [styles.railLink, (active || hovered) && { backgroundColor: active ? accent.soft : c.hover }]}>
            <Icon name={item.icon} size={20} color={active ? accent.strong : c.ink2} weight={active ? 1.9 : 1.6} />
            <Text variant="micro" numberOfLines={1} style={{ color: active ? accent.strong : c.ink2 }}>
              {t(item.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function TabBar() {
  const { c } = useTheme();
  const t = useT();
  const go = useGo();
  const pathname = usePathname();
  const insets = useInsets();
  const requests = useSocial(waitingForMe) > 0;
  return (
    <View
      role="navigation"
      aria-label={t('mainMenu')}
      style={[styles.tabs, { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: insets.bottom }]}>
      {tabs.map((tab) => (
        <Tab
          key={tab.href}
          item={tab}
          active={pathname === tab.href || !!tab.also?.includes(pathname)}
          dot={tab.href === '/friends' && requests}
          onPress={() => go(tab.href)}
        />
      ))}
    </View>
  );
}

function Tab({ item, active, dot, onPress }: { item: Item; active: boolean; dot: boolean; onPress: () => void }) {
  const { c, accent } = useTheme();
  const t = useT();
  const on = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    on.set(withSpring(active ? 1 : 0, motion.snappy));
  }, [active, on]);
  const mark = useAnimatedStyle(() => ({ opacity: on.get(), transform: [{ scaleX: 0.3 + on.get() * 0.7 }] }));
  const color = active ? accent.strong : c.ink3;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={t(item.label)}
      accessibilityState={{ selected: active }}
      aria-selected={active}
      onPress={() => {
        haptic.tick();
        onPress();
      }}
      style={styles.tab}>
      <Animated.View style={[styles.tabMark, { backgroundColor: accent.mark }, mark]} />
      <View>
        <Icon name={item.icon} size={23} color={color} weight={active ? 2 : 1.6} />
        {dot && <View style={[styles.dot, { backgroundColor: accent.mark, borderColor: c.surface }]} />}
      </View>
      <Text variant="micro" style={{ color }}>
        {t(item.label)}
      </Text>
    </Pressable>
  );
}

/** Phone: writing a task is one tap away on the screens that are about days. */
export function AddButton() {
  const { accent } = useTheme();
  const t = useT();
  const pathname = usePathname();
  const insets = useInsets();
  const date = useUi((s) => s.date);
  if (pathname !== '/' && pathname !== '/calendar') return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('quickAdd')}
      onPress={() => openSheet({ name: 'quick', date })}
      style={({ pressed }) => [
        styles.add,
        { backgroundColor: accent.strong, bottom: TAB_HEIGHT + 16 + insets.bottom, transform: [{ scale: pressed ? 0.94 : 1 }] },
      ]}>
      <Icon name="plus" size={26} color={accent.on} weight={2} />
    </Pressable>
  );
}

export const TAB_HEIGHT = 58;

const styles = StyleSheet.create({
  sidebar: { width: 248, borderRightWidth: 1, paddingHorizontal: 14, paddingBottom: 14 },
  brand: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12, marginBottom: 20 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 38, borderRadius: radius.md, paddingHorizontal: 12 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, paddingTop: 14, paddingHorizontal: 6 },
  sample: { borderWidth: 1, borderRadius: radius.md, padding: 12, gap: 10, marginBottom: 14 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  rail: { width: 84, borderRightWidth: 1, alignItems: 'center', gap: 3 },
  railLink: { width: 70, height: 50, gap: 3, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', borderTopWidth: 1 },
  tab: { flex: 1, height: 58, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabMark: { position: 'absolute', top: -1, width: 24, height: 2, borderRadius: 1 },
  dot: { position: 'absolute', top: -1, right: -3, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5 },
  add: { position: 'absolute', right: 18, width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 18px rgba(32, 35, 51, 0.22)' },
});
