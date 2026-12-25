import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ColorPicker } from '@/components/color-picker';
import { Screen, Section } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Chip, Field, Row, Segmented, Toggle } from '@/components/ui/controls';
import { Pressable } from '@/components/ui/pressable';
import { Text } from '@/components/ui/text';
import { TimeField } from '@/features/tasks/time-field';
import { useFormat, useT, type Key } from '@/i18n';
import { todayKey } from '@/lib/date';
import { alive, byOrder } from '@/lib/day';
import { fromBackup, toBackup } from '@/lib/backup';
import { fromIcs, icsFileName, toIcs } from '@/lib/ics';
import { deleteAccount, signOut } from '@/services/auth';
import { askCalendarAccess, deviceCalendarAvailable, listDeviceCalendars, refreshDeviceEvents, type DeviceCalendar } from '@/services/calendar';
import { openText, saveText } from '@/services/files';
import { askPermission } from '@/services/notifications';
import { saveProfile } from '@/services/social';
import { syncNow } from '@/services/sync';
import { setEvents, useCalendars } from '@/stores/calendars';
import { getTables, replaceData, useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { setSettings, useSettings } from '@/stores/settings';
import { loadSample, startOver } from '@/stores/start';
import { openSheet, showToast } from '@/stores/ui';
import { accents, useTheme, type AccentName } from '@/theme';

export default function SettingsScreen() {
  const t = useT();
  return (
    <Screen title={t('settings')} maxWidth={680}>
      <Profile />
      <Appearance />
      <Categories />
      <DayHours />
      <Reminders />
      <Calendars />
      <YourData />
    </Screen>
  );
}

function Profile() {
  const t = useT();
  const f = useFormat();
  const { status, email, sync, lastSync } = useSession();
  const { name, avatarColor } = useSettings();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const syncText =
    sync === 'syncing' ? t('syncing') : sync === 'offline' ? t('syncOffline') : sync === 'error' ? t('syncError') : lastSync ? t('synced', { ago: f.ago(new Date(lastSync).toISOString()) }) : t('syncing');

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Avatar name={name || email || 'D'} color={avatarColor} size={56} />
        <View style={{ flex: 1 }}>
          <Text variant="title">{name || t('noName')}</Text>
          <Text variant="small" tone="ink3">
            {status === 'signedIn' ? email : t('onThisDevice')}
          </Text>
        </View>
        <Button small kind="secondary" label={editing ? t('done') : t('edit')} onPress={() => { setEditing(!editing); if (editing) void saveProfile(); }} />
      </View>
      {editing && (
        <View style={{ gap: 16, marginTop: 20 }}>
          <Field label={t('name')} value={name} onChangeText={(v) => setSettings({ name: v })} maxLength={30} />
          <ColorPicker value={avatarColor} onChange={(color) => setSettings({ avatarColor: color })} />
        </View>
      )}
      <View style={{ marginTop: 16 }}>
        {status === 'signedOut' && <Row icon="user" title={t('signIn')} detail={t('signInLead')} onPress={() => openSheet({ name: 'account' })} />}
        {status === 'off' && <Row icon="user" title={t('signIn')} detail={t('signInOffHint')} onPress={() => openSheet({ name: 'account' })} />}
        {status === 'signedIn' && (
          <>
            <Row icon="sync" title={t('sync')} detail={syncText} right={<Button small kind="plain" label={t('syncNow')} onPress={() => void syncNow()} />} />
            <Row
              icon="user"
              title={t('signOut')}
              detail={t('signOutHint')}
              onPress={async () => {
                if ((await signOut()) === 'unsent') showToast(t('signOutUnsent'));
              }}
            />
            {confirming ? (
              <Confirm
                text={t('deleteAccountConfirm')}
                action={t('deleteAccount')}
                onCancel={() => setConfirming(false)}
                onConfirm={async () => {
                  try {
                    await deleteAccount();
                  } catch {
                    showToast(t('deleteAccountFailed'));
                  }
                  setConfirming(false);
                }}
              />
            ) : (
              <Row icon="trash" danger title={t('deleteAccount')} onPress={() => setConfirming(true)} />
            )}
          </>
        )}
      </View>
    </View>
  );
}

function Confirm({ text, action, onConfirm, onCancel }: { text: string; action: string; onConfirm: () => void; onCancel: () => void }) {
  const { c } = useTheme();
  const t = useT();
  return (
    <View role="alert" style={[styles.confirm, { borderColor: c.danger }]}>
      <Text variant="body">{text}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button small kind="secondary" label={t('cancel')} onPress={onCancel} />
        <Button small kind="danger" label={action} onPress={onConfirm} />
      </View>
    </View>
  );
}

function Appearance() {
  const t = useT();
  const { scheme, c } = useTheme();
  const { theme, accent, language, weekStart } = useSettings();
  return (
    <Section title={t('appearance')}>
      <Setting label={t('theme')}>
        <Segmented
          label={t('theme')}
          value={theme}
          onChange={(v) => setSettings({ theme: v })}
          options={[
            { value: 'system', label: t('themeSystem') },
            { value: 'light', label: t('themeLight') },
            { value: 'dark', label: t('themeDark') },
          ]}
          style={{ width: 220 }}
        />
      </Setting>
      <Setting label={t('accent')}>
        <View role="radiogroup" aria-label={t('accent')} style={{ flexDirection: 'row', gap: 10 }}>
          {(Object.keys(accents) as AccentName[]).map((name) => (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityLabel={t(`accent_${name}`)}
              accessibilityState={{ checked: accent === name }}
              aria-checked={accent === name}
              onPress={() => setSettings({ accent: name })}
              style={[styles.accent, { borderColor: accent === name ? c.ink : 'transparent' }]}>
              <View style={{ flex: 1, borderRadius: 8, backgroundColor: accents[name][scheme].mark }} />
            </Pressable>
          ))}
        </View>
      </Setting>
      <Setting label={t('language')}>
        <Segmented
          label={t('language')}
          value={language}
          onChange={(v) => setSettings({ language: v })}
          options={[
            { value: 'ko', label: '한국어' },
            { value: 'en', label: 'English' },
          ]}
          style={{ width: 180 }}
        />
      </Setting>
      <Setting label={t('weekStarts')}>
        <Segmented
          label={t('weekStarts')}
          value={String(weekStart) as '0' | '1'}
          onChange={(v) => setSettings({ weekStart: v === '0' ? 0 : 1 })}
          options={[
            { value: '1', label: t('monday') },
            { value: '0', label: t('sunday') },
          ]}
          style={{ width: 180 }}
        />
      </Setting>
    </Section>
  );
}

function Setting({ label, detail, children }: { label: string; detail?: string; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[styles.setting, { borderBottomColor: c.line }]}>
      <View style={{ flexGrow: 1, flexShrink: 1, gap: 1 }}>
        <Text variant="bodyMedium">{label}</Text>
        {detail && (
          <Text variant="small" tone="ink3">
            {detail}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

function Categories() {
  const { c, cat } = useTheme();
  const t = useT();
  const table = useData((s) => s.tables.categories);
  const tasks = useData((s) => s.tables.tasks);
  const list = alive(table).sort(byOrder);
  const counts = alive(tasks).reduce<Record<string, number>>((acc, task) => {
    acc[task.categoryId] = (acc[task.categoryId] ?? 0) + 1;
    return acc;
  }, {});
  return (
    <Section title={t('categories')} right={<Button small kind="plain" icon="plus" label={t('add')} onPress={() => openSheet({ name: 'category' })} />}>
      {list.map((k) => (
        <Pressable
          key={k.id}
          accessibilityRole="button"
          accessibilityLabel={`${k.name}, ${t('edit')}`}
          onPress={() => openSheet({ name: 'category', categoryId: k.id })}
          style={({ hovered }) => [styles.category, { borderBottomColor: c.line }, hovered && { backgroundColor: c.canvas }]}>
          <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: cat(k.color) }} />
          <Text variant="bodyMedium" style={{ flex: 1 }}>
            {k.name}
          </Text>
          <Text variant="small" tone="ink3" tabular>
            {t('itemCount', { count: counts[k.id] ?? 0 })}
          </Text>
        </Pressable>
      ))}
    </Section>
  );
}

function DayHours() {
  const t = useT();
  const f = useFormat();
  const { dayStart, dayEnd, capacity } = useSettings();
  return (
    <Section title={t('dayHours')}>
      <Setting label={t('dayStarts')}>
        <TimeField label={t('dayStarts')} value={dayStart} step={60} max={dayEnd - 240} onChange={(v) => setSettings({ dayStart: Math.floor(v / 60) * 60 })} />
      </Setting>
      <Setting label={t('dayEnds')}>
        <TimeField label={t('dayEnds')} value={dayEnd} step={60} max={1440} onChange={(v) => setSettings({ dayEnd: Math.max(dayStart + 240, Math.ceil(v / 60) * 60) })} />
      </Setting>
      <Setting label={t('capacity')} detail={t('capacityHint')}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[4, 6, 8, 10].map((h) => (
            <Chip key={h} label={f.duration(h * 60)} selected={capacity === h * 60} onPress={() => setSettings({ capacity: h * 60 })} />
          ))}
        </View>
      </Setting>
    </Section>
  );
}

function Reminders() {
  const t = useT();
  const { reminders, eveningReminder } = useSettings();
  return (
    <Section title={t('reminders')}>
      <Setting label={t('remindersOn')} detail={t(deviceCalendarAvailable ? 'remindersHint' : 'remindersHintWeb')}>
        <Toggle
          label={t('remindersOn')}
          value={reminders}
          onChange={async (on) => {
            if (on && !(await askPermission())) {
              showToast(t('notificationsBlocked'));
              return;
            }
            setSettings({ reminders: on });
          }}
        />
      </Setting>
      {reminders && (
        <Setting label={t('eveningReminder')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {eveningReminder !== null && (
              <TimeField label={t('eveningReminder')} value={eveningReminder} step={30} onChange={(v) => setSettings({ eveningReminder: v })} />
            )}
            <Toggle label={t('eveningReminder')} value={eveningReminder !== null} onChange={(on) => setSettings({ eveningReminder: on ? 1290 : null })} />
          </View>
        </Setting>
      )}
    </Section>
  );
}

function Calendars() {
  const t = useT();
  const { c } = useTheme();
  const ids = useSettings((s) => s.calendarIds);
  const imported = useCalendars((s) => s.imported);
  const [calendars, setCalendars] = useState<DeviceCalendar[]>([]);
  const sources = [...new Set(imported.map((e) => e.source))];

  useEffect(() => {
    void listDeviceCalendars().then(setCalendars);
  }, []);

  return (
    <Section title={t('calendars')}>
      <Text variant="body" tone="ink3" style={{ marginBottom: 6 }}>
        {t(deviceCalendarAvailable ? 'calendarsHint' : 'calendarsHintWeb')}
      </Text>
      {deviceCalendarAvailable && calendars.length === 0 && (
        <Row
          icon="calendar"
          title={t('connectCalendar')}
          onPress={async () => {
            if (await askCalendarAccess()) setCalendars(await listDeviceCalendars());
            else showToast(t('calendarBlocked'));
          }}
        />
      )}
      {calendars.map((k) => (
        <View key={k.id} style={[styles.category, { borderBottomColor: c.line }]}>
          <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: k.color }} />
          <Text variant="bodyMedium" style={{ flex: 1 }}>
            {k.title}
          </Text>
          <Toggle
            label={k.title}
            value={ids.includes(k.id)}
            onChange={(on) => {
              setSettings({ calendarIds: on ? [...ids, k.id] : ids.filter((id) => id !== k.id) });
              void refreshDeviceEvents();
            }}
          />
        </View>
      ))}
      {sources.map((source) => (
        <Row
          key={source}
          icon="calendar"
          title={source}
          detail={t('itemCount', { count: imported.filter((e) => e.source === source).length })}
          right={<Button small kind="plain" label={t('remove')} onPress={() => setEvents({ imported: imported.filter((e) => e.source !== source) })} />}
        />
      ))}
      <Row
        icon="upload"
        title={t('importIcs')}
        onPress={async () => {
          const file = await openText(['.ics', 'text/calendar']);
          if (!file) return;
          const source = file.name.replace(/\.ics$/i, '');
          const events = fromIcs(file.text, source);
          if (!events.length) return showToast(t('importEmpty'));
          setEvents({ imported: [...imported.filter((e) => e.source !== source), ...events] });
          showToast(t('imported', { count: events.length }));
        }}
      />
      <Row
        icon="download"
        title={t('exportIcs')}
        onPress={() => void saveText(icsFileName(), toIcs(Object.values(getTables().tasks), getTables().categories), 'text/calendar')}
      />
    </Section>
  );
}

function YourData() {
  const t = useT();
  const sample = useData((s) => s.sample);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const [confirm, setConfirm] = useState<{ text: Key; action: Key; run: () => void } | null>(null);

  return (
    <Section title={t('yourData')}>
      <Row icon="download" title={t('backup')} detail={t('backupHint')} onPress={() => void saveText(`daylog-${todayKey()}.json`, toBackup(getTables()), 'application/json')} />
      {!signedIn && (
        <>
          <Row
            icon="upload"
            title={t('restore')}
            onPress={async () => {
              const file = await openText(['.json', 'application/json']);
              if (!file) return;
              const tables = fromBackup(file.text);
              if (!tables) return showToast(t('restoreInvalid'));
              setConfirm({
                text: 'restoreConfirm',
                action: 'restore',
                run: () => {
                  replaceData(tables);
                  showToast(t('restored'));
                },
              });
            }}
          />
          {!sample && (
            <Row
              icon="planner"
              title={t('loadSample')}
              onPress={() => setConfirm({ text: 'sampleConfirm', action: 'loadSample', run: loadSample })}
            />
          )}
          <Row
            icon="trash"
            danger
            title={sample ? t('endSample') : t('eraseAll')}
            onPress={() =>
              setConfirm({
                text: sample ? 'endSampleConfirm' : 'eraseConfirm',
                action: sample ? 'endSample' : 'eraseAll',
                run: startOver,
              })
            }
          />
        </>
      )}
      {confirm && (
        <Confirm
          text={t(confirm.text)}
          action={t(confirm.action)}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            confirm.run();
            setConfirm(null);
          }}
        />
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  setting: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16, rowGap: 10, minHeight: 62, paddingVertical: 10, borderBottomWidth: 1 },
  accent: { width: 36, height: 36, borderRadius: 12, borderWidth: 2, padding: 2 },
  category: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: 1, paddingHorizontal: 4 },
  confirm: { borderWidth: 1, borderRadius: 12, padding: 16, gap: 14, marginTop: 12 },
});
