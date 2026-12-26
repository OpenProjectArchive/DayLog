import { usePathname, useRouter } from 'expo-router';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useT } from '@/i18n';
import { useInsets, useLayout, useTheme } from '@/theme';

import { IconButton } from './ui/button';
import { Text } from './ui/text';

/** Phone screens reached from another one rather than from the tab bar. */
const nested = ['/insights', '/journal', '/focus', '/planner', '/settings', '/search', '/review'];

/** Page frame: consistent gutters, a title row, and room for the phone tab bar. */
export function Screen({
  title,
  lead,
  actions,
  children,
  maxWidth = 860,
  scrollRef,
  contentStyle,
}: {
  title?: string;
  lead?: string;
  actions?: ReactNode;
  children: ReactNode;
  maxWidth?: number;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const { isPhone } = useLayout();
  const insets = useInsets();
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const back = isPhone && nested.includes(pathname);
  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: c.surface }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingTop: insets.top + (isPhone ? 14 : 36),
        paddingBottom: insets.bottom + (isPhone ? 110 : 56),
        paddingHorizontal: isPhone ? 20 : 40,
      }}>
      <View style={[{ width: '100%', maxWidth, alignSelf: 'center' }, contentStyle]}>
        {back && (
          <IconButton
            name="left"
            size={22}
            label={t('back')}
            onPress={() => (router.canGoBack() ? router.back() : router.navigate('/me'))}
            style={{ marginLeft: -10, marginBottom: 4 }}
          />
        )}
        {title && (
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant={isPhone ? 'title' : 'display'} accessibilityRole="header">
                {title}
              </Text>
              {lead && (
                <Text variant="body" tone="ink3">
                  {lead}
                </Text>
              )}
            </View>
            {actions && <View style={styles.actions}>{actions}</View>}
          </View>
        )}
        {children}
      </View>
    </ScrollView>
  );
}

export function Section({
  title,
  right,
  children,
  style,
}: {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ marginTop: 36 }, style]}>
      <View style={styles.section}>
        <Text variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 20, minHeight: 40 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  section: { flexDirection: 'row', alignItems: 'center', minHeight: 34, marginBottom: 8, gap: 8 },
});
