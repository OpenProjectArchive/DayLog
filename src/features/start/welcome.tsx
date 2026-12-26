import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { DayStrip } from '@/components/day-strip';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { Chip, Field, Segmented } from '@/components/ui/controls';
import { Text } from '@/components/ui/text';
import { NewCategory } from '@/features/settings/new-category';
import { useT } from '@/i18n';
import type { Strip } from '@/lib/strip';
import { useSession } from '@/stores/session';
import { setSettings, useSettings } from '@/stores/settings';
import { begin, loadSample, starters, type Starter } from '@/stores/start';
import { openSheet } from '@/stores/ui';
import { type, useInsets, useLayout, useTheme, type CategoryColor } from '@/theme';

/** A full, half-finished day, drawn large. */
function useExample(): Strip {
  return useMemo(() => {
    const cells: Strip['cells'] = Array.from({ length: 48 }, () => ({ color: null, done: false }));
    const dots: Strip['dots'] = [];
    const block = (from: number, to: number, color: CategoryColor, done: boolean) => {
      for (let i = from; i < to; i++) cells[i] = { color, done };
      if (done) dots.push({ slot: to - 1, color });
    };
    block(15, 16, 'mint', true);
    block(18, 21, 'lilac', true);
    block(22, 24, 'lilac', true);
    block(27, 30, 'butter', true);
    block(32, 34, 'sky', false);
    block(37, 39, 'mint', false);
    block(42, 43, 'peach', false);
    return { cells, dots };
  }, []);
}

export function Welcome() {
  const { c, cat } = useTheme();
  const { isPhone } = useLayout();
  const insets = useInsets();
  const t = useT();
  const strip = useExample();
  const status = useSession((s) => s.status);
  const language = useSettings((s) => s.language);
  const [name, setName] = useState('');
  const [chosen, setChosen] = useState<Starter[]>(['research', 'personal']);
  const [own, setOwn] = useState<string[]>([]);

  const addOwn = (title: string) => {
    const same = (other: string) => other.toLowerCase() === title.toLowerCase();
    const starter = starters.find((s) => same(t(`cat_${s.key}`)));
    if (starter) setChosen([...new Set([...chosen, starter.key])]);
    else if (!own.some(same)) setOwn([...own, title]);
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: c.surface }}
      contentContainerStyle={{
        flexGrow: 1,
        paddingTop: insets.top + (isPhone ? 22 : 36),
        paddingBottom: insets.bottom + 28,
        paddingHorizontal: isPhone ? 24 : 48,
      }}>
      <View style={styles.top}>
        <Logo />
        <Segmented
          label={t('language')}
          value={language}
          onChange={(v) => setSettings({ language: v })}
          options={[
            { value: 'ko', label: '한국어' },
            { value: 'en', label: 'English' },
          ]}
          style={{ width: 160 }}
        />
      </View>

      <View style={[styles.body, { gap: isPhone ? 30 : 44 }]}>
        <View style={{ gap: isPhone ? 24 : 34 }}>
          <DayStrip strip={strip} height={isPhone ? 92 : 132} now={930} reveal labels label={t('tagline')} />
          <Animated.View entering={FadeInDown.duration(420).delay(180)} style={{ gap: 8 }}>
            <Text
              accessibilityRole="header"
              style={[type.display, !isPhone && { fontSize: 46, lineHeight: 56, letterSpacing: -1.7 }]}>
              {t('tagline')}
            </Text>
            <Text variant="body" tone="ink2" style={{ fontSize: 16, lineHeight: 25 }}>
              {t('welcomeLead')}
            </Text>
          </Animated.View>
        </View>

        <Animated.View entering={FadeInDown.duration(420).delay(280)} style={{ gap: 22 }}>
          <View style={{ gap: 4 }}>
            <Text variant="heading">{t('whatFills')}</Text>
            <Text variant="small" tone="ink3">
              {t('whatFillsHint')}
            </Text>
            <View style={styles.chips}>
              {starters.map((s) => (
                <Chip
                  key={s.key}
                  label={t(`cat_${s.key}`)}
                  color={cat(s.color)}
                  selected={chosen.includes(s.key)}
                  onPress={() => setChosen(chosen.includes(s.key) ? chosen.filter((k) => k !== s.key) : [...chosen, s.key])}
                />
              ))}
              {own.map((title) => (
                <Chip key={title} label={title} selected onRemove={() => setOwn(own.filter((o) => o !== title))} />
              ))}
              <NewCategory onAdd={addOwn} />
            </View>
          </View>
          <Field label={t('nameOptional')} value={name} onChangeText={setName} maxLength={30} autoComplete="given-name" style={{ maxWidth: 320 }} />
          <View style={styles.actions}>
            <Button label={t('begin')} onPress={() => begin(name, chosen, own)} style={isPhone ? { width: '100%' } : { minWidth: 150 }} />
            <Button kind={isPhone ? 'secondary' : 'plain'} label={t('loadSample')} onPress={loadSample} style={isPhone && { width: '100%' }} />
            {status === 'signedOut' && (
              <Button kind="plain" label={t('haveAccount')} onPress={() => openSheet({ name: 'account' })} style={isPhone && { width: '100%' }} />
            )}
          </View>
        </Animated.View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  body: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 720, alignSelf: 'center', paddingTop: 36 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
});
