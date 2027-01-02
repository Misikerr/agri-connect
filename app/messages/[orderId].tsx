import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useResource } from '@/hooks/useResource';
import { authenticatedRequest } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { colors, radius, spacing } from '@/theme/tokens';

interface MessageItem {
  _id: string;
  body: string;
  createdAt: string;
  sender: { _id: string; fullName: string; role: string };
}

export default function OrderChatPage() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { user } = useSession();
  const { t, tRole } = useLanguage();
  const { data, loading, error, reload } = useResource<{ items: MessageItem[] }>(`/messages/${orderId}`, Boolean(orderId));
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const timer = setInterval(reload, 12000);
    return () => clearInterval(timer);
  }, [reload]);

  async function send() {
    if (!body.trim()) return;
    setBusy(true);
    setFeedback('');
    try {
      await authenticatedRequest(`/messages/${orderId}`, {
        method: 'POST',
        body: JSON.stringify({ body: body.trim() })
      });
      setBody('');
      reload();
    } catch (reason) {
      setFeedback(reason instanceof Error ? reason.message : 'Message could not be sent');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppScreen headerTitle={t('orderChatEyebrow')} showBack>
      <PageTitle
        eyebrow={t('orderChatEyebrow')}
        title={t('messages')}
        subtitle={t('orderChatSub')}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      {feedback ? <Notice tone="error" message={feedback} /> : null}
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {!loading && !data?.items.length ? (
        <Notice message={t('noMessagesYet')} />
      ) : null}

      <View style={styles.thread}>
        {data?.items.map(message => {
          const isMine = message.sender._id === user?.id;
          return (
            <View key={message._id} style={[styles.message, isMine ? styles.mine : styles.theirs]}>
              <SurfaceCard variant={isMine ? 'tinted' : 'elevated'} style={[styles.bubble, isMine && styles.mineBubble]}>
                <AppText variant="micro" color={isMine ? colors.primaryDark : colors.muted}>
                  {message.sender.fullName.toUpperCase()} · {tRole(message.sender.role).toUpperCase()}
                </AppText>
                <AppText>{message.body}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  {new Date(message.createdAt).toLocaleString()}
                </AppText>
              </SurfaceCard>
            </View>
          );
        })}
      </View>

      <SurfaceCard style={styles.composer}>
        <FormField
          label={t('writeMessage')}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={2000}
          placeholder={t('messagePlaceholder')}
        />
        <PrimaryButton
          label={busy ? t('sendingMessage') : t('sendMessageBtn')}
          icon="send-outline"
          loading={busy}
          disabled={busy || !body.trim()}
          onPress={() => void send()}
        />
      </SurfaceCard>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  thread: { gap: spacing.sm },
  message: { maxWidth: '88%' },
  mine: { alignSelf: 'flex-end' },
  theirs: { alignSelf: 'flex-start' },
  bubble: { padding: spacing.md, gap: 4, borderRadius: radius.lg },
  mineBubble: { borderColor: colors.surfaceStrong },
  composer: { gap: spacing.sm, marginTop: spacing.xs }
});
