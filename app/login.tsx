import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ApiError, getApiBaseUrl, loadSavedApiBaseUrl, setSavedApiBaseUrl } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { colors, spacing } from '@/theme/tokens';

export default function LoginScreen() {
  const { signIn } = useSession();
  const { t } = useLanguage();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [serverStatus, setServerStatus] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [savingServer, setSavingServer] = useState(false);

  useEffect(() => {
    void loadSavedApiBaseUrl().then(() => setServerUrl(getApiBaseUrl()));
  }, []);

  async function saveServerUrl(nextUrl: string) {
    setServerStatus(null);
    setSavingServer(true);
    try {
      const saved = await setSavedApiBaseUrl(nextUrl);
      setServerUrl(saved);
      const origin = saved.replace(/\/api\/?$/, '');
      const healthHeaders: Record<string, string> = saved.includes('ngrok') ? { 'ngrok-skip-browser-warning': '1' } : {};
      const res = await fetch(`${origin}/health`, { headers: healthHeaders });
      if (!res.ok) throw new Error(`Server responded with ${res.status}`);
      setServerStatus({ tone: 'success', message: `Connected to ${saved}` });
    } catch (reason) {
      setServerStatus({
        tone: 'error',
        message: reason instanceof Error ? reason.message : 'Saved, but could not reach /health.'
      });
    } finally {
      setSavingServer(false);
    }
  }

  async function submit() {
    setError('');
    setBusy(true);
    try {
      const account = await signIn({ login: login.trim(), password });
      router.replace(`/${account.role}` as never);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : 'Could not sign in. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppScreen headerTitle={t('signIn')} showBack onBack={() => router.replace('/')}>
      <PageTitle
        eyebrow={t('brandTag')}
        title={t('welcomeBack')}
        subtitle={t('signInSubtitle')}
      />
      <SurfaceCard>
        {error ? <Notice tone="error" message={error} /> : null}
        <FormField
          label={t('phoneOrEmail')}
          value={login}
          onChangeText={setLogin}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="username"
          returnKeyType="next"
          icon="person-outline"
          placeholder={t('phonePlaceholder')}
        />
        <FormField
          label={t('password')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          icon="lock-closed-outline"
          onSubmitEditing={() => void submit()}
        />
        <PrimaryButton
          label={busy ? t('signingIn') : t('signIn')}
          icon="log-in-outline"
          loading={busy}
          disabled={busy || !login.trim() || !password}
          onPress={() => void submit()}
        />
        <Pressable onPress={() => router.push('/forgot-password' as never)} style={styles.forgotLink}>
          <AppText variant="caption" color={colors.primary}>
            {t('forgotPassword')}
          </AppText>
        </Pressable>
      </SurfaceCard>
      <View style={styles.footer}>
        <AppText color={colors.muted}>{t('newToApp')} </AppText>
        <AppText variant="label" color={colors.primary} onPress={() => router.replace('/register')}>
          {t('createAccount')}
        </AppText>
      </View>

      <Pressable onPress={() => setShowServerConfig(v => !v)} style={styles.serverToggle}>
        <AppText variant="caption" color={colors.muted}>
          {showServerConfig ? t('serverSettingsHide') : t('serverLabel', { url: serverUrl })}
        </AppText>
      </Pressable>

      {showServerConfig ? (
        <SurfaceCard>
          <FormField
            label={t('apiServerUrl')}
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            keyboardType="url"
            icon="globe-outline"
            placeholder="https://your-api.onrender.com"
          />
          {serverStatus ? <Notice tone={serverStatus.tone} message={serverStatus.message} /> : null}
          <View style={styles.serverActions}>
            <PrimaryButton
              label={savingServer ? t('testing') : t('saveAndTest')}
              size="sm"
              loading={savingServer}
              disabled={savingServer || !serverUrl.trim()}
              style={styles.serverBtn}
              onPress={() => void saveServerUrl(serverUrl)}
            />
            <PrimaryButton
              label={t('reset')}
              variant="outline"
              size="sm"
              disabled={savingServer}
              onPress={() => void saveServerUrl('')}
            />
          </View>
        </SurfaceCard>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  forgotLink: { alignSelf: 'flex-end', paddingVertical: 2 },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: spacing.sm },
  serverToggle: { alignItems: 'center', paddingVertical: spacing.xs },
  serverActions: { flexDirection: 'row', gap: spacing.sm },
  serverBtn: { flex: 1 }
});
