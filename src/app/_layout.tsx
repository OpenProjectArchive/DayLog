import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ToastHost } from '@/components/toast';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Background } from '@/features/shell/background';
import { AddButton, main, Rail, Sidebar, TabBar } from '@/features/shell/nav';
import { SheetHost } from '@/features/shell/sheet-host';
import { Welcome } from '@/features/start/welcome';
import { DragProvider } from '@/features/tasks/drag';
import { useT } from '@/i18n';
import { useCalendars } from '@/stores/calendars';
import { useData } from '@/stores/data';
import { useFocus } from '@/stores/focus';
import { useSettings } from '@/stores/settings';
import { useLayout, useTheme } from '@/theme';
import { fontAssets } from '@/theme/font-assets';

void SplashScreen.preventAutoHideAsync();

const stores = [useData, useSettings, useFocus, useCalendars];
const subscribe = (onChange: () => void) => {
  const stops = stores.map((s) => s.persist.onFinishHydration(onChange));
  return () => stops.forEach((stop) => stop());
};
const loaded = () => stores.every((s) => s.persist.hasHydrated());
const useStoresReady = () => useSyncExternalStore(subscribe, loaded, () => false);

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts(fontAssets);
  const storesReady = useStoresReady();
  const ready = storesReady && (fontsReady || !!fontError);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <App />
    </GestureHandlerRootView>
  );
}

function App() {
  const { c, scheme, accent } = useTheme();
  const { kind } = useLayout();
  const onboarded = useSettings((s) => s.onboarded);
  const theme = useMemo(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: c.surface, card: c.surface, text: c.ink, border: c.line, primary: accent.mark } };
  }, [scheme, c, accent]);

  return (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <DragProvider>
        <View style={{ flex: 1, backgroundColor: c.surface }}>
          <Tabs options={{ backBehavior: 'history' }} style={{ flex: 1 }}>
            <View style={{ flex: 1, flexDirection: kind === 'phone' ? 'column' : 'row' }}>
              {kind === 'desktop' && <Sidebar />}
              {kind === 'tablet' && <Rail />}
              <TabSlot style={{ flex: 1 }} />
              {kind === 'phone' && <TabBar />}
            </View>
            <TabList style={{ display: 'none' }}>
              {main.map((item) => (
                <TabTrigger key={item.href} name={item.href === '/' ? 'index' : item.href.slice(1)} href={item.href} />
              ))}
              <TabTrigger name="settings" href="/settings" />
              <TabTrigger name="search" href="/search" />
              <TabTrigger name="review" href="/review" />
              <TabTrigger name="me" href="/me" />
            </TabList>
          </Tabs>
          {kind === 'phone' && <AddButton />}
          {!onboarded && (
            <View style={StyleSheet.absoluteFill}>
              <Welcome />
            </View>
          )}
        </View>
        <SheetHost />
        <ToastHost />
        <Background />
      </DragProvider>
    </ThemeProvider>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { c } = useTheme();
  const t = useT();
  useEffect(() => {
    console.error(error);
    void SplashScreen.hideAsync();
  }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, justifyContent: 'center', padding: 32, gap: 10 }}>
      <Text variant="title">{t('crashed')}</Text>
      <Text variant="body" tone="ink2">
        {t('crashedHint')}
      </Text>
      <Button label={t('retry')} onPress={() => void retry()} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
    </View>
  );
}
