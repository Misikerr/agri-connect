import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { apiRequest, ApiError } from '@/services/api';
import { colors, spacing } from '@/theme/tokens';

export default function ForgotPasswordScreen() {
  const [login, setLogin] = useState('');
  const [fullName, setFullName] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [issuedCode, setIssuedCode] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function requestCode() {
    setError('');
    setMessage('');
    if (login.trim().length < 3) {
      setError('Enter your registered phone number or email.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Enter the full name registered on your account.');
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest<{ ok: boolean; message: string; resetCode?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ login: login.trim(), fullName: fullName.trim() })
      });
      setMessage(result.message);
      if (result.resetCode) {
        setIssuedCode(result.resetCode);
        setCode(result.resetCode);
      }
      setStep('reset');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Could not verify your account.');
    } finally {
      setBusy(false);
    }
  }

  async function submitReset() {
    setError('');
    setMessage('');
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit recovery code.');
      return;
    }
    if (newPassword.length < 4) {
      setError('New password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const result = await apiRequest<{ ok: boolean; message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          login: login.trim(),
          code: code.trim(),
          newPassword
        })
      });
      setMessage(result.message);
      setStep('done');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppScreen headerTitle="Recover password" showBack onBack={() => router.replace('/login')}>
      <PageTitle
        eyebrow="Account recovery"
        title="Reset your password"
        subtitle="Verify your registered phone or email and full name to set a new password."
      />

      {error ? <Notice tone="error" message={error} /> : null}
      {message ? <Notice tone="success" message={message} /> : null}

      {step === 'request' ? (
        <SurfaceCard>
          <FormField
            label="Phone number or email"
            value={login}
            onChangeText={setLogin}
            autoCapitalize="none"
            keyboardType="email-address"
            icon="person-outline"
            placeholder="09…, +251…, or you@example.com"
          />
          <FormField
            label="Full name on account"
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
            icon="id-card-outline"
            placeholder="Enter the full name you signed up with"
          />
          <PrimaryButton
            label={busy ? 'Checking account…' : 'Get recovery code'}
            icon="key-outline"
            loading={busy}
            disabled={busy}
            onPress={() => void requestCode()}
          />
        </SurfaceCard>
      ) : null}

      {step === 'reset' ? (
        <SurfaceCard>
          {issuedCode ? (
            <Notice
              tone="info"
              message={`Your 6-digit recovery code is: ${issuedCode} (valid for 15 minutes).`}
            />
          ) : null}
          <FormField
            label="6-digit recovery code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
            icon="shield-checkmark-outline"
            placeholder="123456"
          />
          <FormField
            label="New password (4+ characters)"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            icon="lock-closed-outline"
          />
          <FormField
            label="Confirm new password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            icon="lock-closed-outline"
          />
          <PrimaryButton
            label={busy ? 'Updating password…' : 'Reset password'}
            icon="checkmark-circle-outline"
            loading={busy}
            disabled={busy}
            onPress={() => void submitReset()}
          />
          <PrimaryButton
            label="Request a new code"
            variant="outline"
            size="sm"
            disabled={busy}
            onPress={() => {
              setStep('request');
              setIssuedCode('');
              setCode('');
              setError('');
              setMessage('');
            }}
          />
        </SurfaceCard>
      ) : null}

      {step === 'done' ? (
        <SurfaceCard>
          <PrimaryButton
            label="Back to sign in"
            icon="log-in-outline"
            onPress={() => router.replace('/login')}
          />
        </SurfaceCard>
      ) : null}

      <View style={styles.footer}>
        <AppText color={colors.muted}>Remembered your password? </AppText>
        <AppText variant="label" color={colors.primary} onPress={() => router.replace('/login')}>
          Sign in
        </AppText>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: spacing.sm }
});
