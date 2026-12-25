import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from '@/components/ui/button';
import { Field, Row } from '@/components/ui/controls';
import { Pressable } from '@/components/ui/pressable';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useT } from '@/i18n';
import { keepFocus } from '@/lib/pointer';
import { sendCode, signInWithApple, signInWithGoogle, verifyCode } from '@/services/auth';
import { requestFriend, setHandle } from '@/services/social';
import { useData } from '@/stores/data';
import { useSession } from '@/stores/session';
import { closeSheet, showToast } from '@/stores/ui';
import { radius, useTheme } from '@/theme';

/** Google, Apple, or a code by email. Shown but switched off while no server is connected. */
export function AccountSheet() {
  const { c } = useTheme();
  const t = useT();
  const off = useSession((s) => s.status === 'off');
  const sample = useData((s) => s.sample);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = /^\S+@\S+\.\S+$/.test(email.trim());

  const attempt = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (e) {
      console.warn('Sign-in failed', e);
      setError(t('signInFailed'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const send = () => attempt(() => sendCode(email.trim()));

  return (
    <Sheet title={t(sent ? 'codeTitle' : 'signIn')} onClosed={closeSheet}>
      {(close) => {
        const finish = async (work: () => Promise<unknown>) => {
          if ((await attempt(work)) && useSession.getState().status === 'signedIn') close();
        };
        const problem = error && (
          <Text variant="small" tone="danger" role="alert">
            {error}
          </Text>
        );
        const verify = (value: string) =>
          void finish(async () => {
            try {
              await verifyCode(email.trim(), value);
            } catch (e) {
              setCode('');
              throw e;
            }
          });

        if (sent)
          return (
            // No entrance here: it hides the field for a moment, and a hidden field cannot take focus.
            <View key="code" style={{ gap: 18 }}>
              <Field
                label={t('codeHint', { email: email.trim() })}
                accessibilityLabel={t('code')}
                value={code}
                onChangeText={(v) => {
                  setCode(v.replace(/\D/g, ''));
                  setError(null);
                }}
                onSubmitEditing={() => code.length >= 6 && verify(code)}
                {...keepFocus}
                autoFocus
                autoComplete="one-time-code"
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={8}
                inputStyle={{ fontSize: 26, lineHeight: 34, letterSpacing: 8, textAlign: 'center', minHeight: 64, fontVariant: ['tabular-nums'] }}
              />
              {problem}
              <Button label={t('signIn')} busy={busy} disabled={code.length < 6} onPress={() => verify(code)} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Button
                  small
                  kind="plain"
                  label={t('otherEmail')}
                  onPress={() => {
                    setSent(false);
                    setCode('');
                    setError(null);
                  }}
                />
                <Button
                  small
                  kind="plain"
                  label={t('resend')}
                  disabled={busy}
                  onPress={async () => {
                    if (await send()) showToast(t('resent'));
                  }}
                />
              </View>
            </View>
          );

        return (
          <View key="start" style={{ gap: 18 }}>
            <Text variant="body" tone={off ? 'peach' : 'ink2'}>
              {t(off ? 'signInOff' : sample ? 'signInSample' : 'signInLead')}
            </Text>
            <View style={{ gap: 9 }}>
              <ProviderButton mark={<GoogleMark />} label={t('withGoogle')} disabled={off || busy} onPress={() => void finish(signInWithGoogle)} />
              {Platform.OS !== 'android' && (
                <ProviderButton mark={<AppleMark />} label={t('withApple')} disabled={off || busy} onPress={() => void finish(signInWithApple)} />
              )}
            </View>
            <View style={styles.or}>
              <View style={[styles.rule, { backgroundColor: c.line }]} />
              <Text variant="small" tone="ink3">
                {t('orEmail')}
              </Text>
              <View style={[styles.rule, { backgroundColor: c.line }]} />
            </View>
            <View style={{ gap: 10 }}>
              <Field
                accessibilityLabel={t('email')}
                placeholder="name@example.com"
                value={email}
                editable={!off}
                onChangeText={(v) => {
                  setEmail(v);
                  setError(null);
                }}
                onSubmitEditing={async () => {
                  if (valid && !busy && (await send())) setSent(true);
                }}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                inputMode="email"
              />
              {problem}
              <Button
                label={t('sendCode')}
                busy={busy}
                disabled={off || !valid}
                onPress={async () => {
                  if (await send()) setSent(true);
                }}
              />
            </View>
          </View>
        );
      }}
    </Sheet>
  );
}

function ProviderButton({ mark, label, disabled, onPress }: { mark: ReactNode; label: string; disabled: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ hovered, pressed }) => [styles.provider, { borderColor: c.lineStrong }, (hovered || pressed) && { backgroundColor: c.hover }]}>
      {mark}
      <Text variant="bodyStrong">{label}</Text>
    </Pressable>
  );
}

function GoogleMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <Path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <Path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </Svg>
  );
}

function AppleMark() {
  const { c } = useTheme();
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill={c.ink}
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  provider: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 48, borderWidth: 1, borderRadius: radius.md },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rule: { flex: 1, height: 1 },
});

export function AddFriendSheet() {
  const t = useT();
  const mine = useSession((s) => s.handle);
  const [handle, setText] = useState('');
  const [own, setOwn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Sheet title={t('addFriend')} onClosed={closeSheet}>
      {(close) => (
        <>
          <Field
            label={t('friendHandle')}
            placeholder="minji"
            value={handle}
            onChangeText={(v) => {
              setText(v);
              setError(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
          />
          {error && (
            <Text variant="small" tone="danger" role="alert">
              {error}
            </Text>
          )}
          <Button
            label={t('sendRequest')}
            busy={busy}
            disabled={handle.trim().length < 3}
            onPress={async () => {
              setBusy(true);
              const result = await requestFriend(handle);
              setBusy(false);
              if (result === 'sent') {
                showToast(t('requestSent'));
                close();
              } else setError(t(`request_${result}`));
            }}
          />
          <View>
            <Row icon="user" title={`@${mine ?? ''}`} detail={t('yourHandle')} right={<Button small kind="plain" label={t('change')} onPress={() => setOwn(own === null ? (mine ?? '') : null)} />} />
            {own !== null && (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                <Field value={own} onChangeText={setOwn} autoCapitalize="none" accessibilityLabel={t('yourHandle')} hint={t('handleRule')} style={{ flex: 1 }} />
                <Button
                  label={t('save')}
                  onPress={async () => {
                    const result = await setHandle(own.trim().toLowerCase());
                    if (result === 'ok') setOwn(null);
                    else showToast(t(result === 'taken' ? 'handleTaken' : 'handleRule'));
                  }}
                />
              </View>
            )}
          </View>
        </>
      )}
    </Sheet>
  );
}
