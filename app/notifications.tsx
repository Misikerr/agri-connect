import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useResource } from '@/hooks/useResource';
import { authenticatedRequest } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { colors, radius, spacing } from '@/theme/tokens';

interface NotificationItem {
  _id: string;
  kind: string;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
}

export default function NotificationsPage() {
  const { t } = useLanguage();
  const { data, loading, error, reload } = useResource<{ items: NotificationItem[]; unread: number }>('/notifications');

  async function markRead(id: string) {
    await authenticatedRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    reload();
  }

  async function markAll() {
    await authenticatedRequest('/notifications/read-all', { method: 'POST' });
    reload();
  }

  return (
    <AppScreen
      headerTitle={t('notificationsTitle')}
      showBack
      rightAction={
        <Pressable onPress={reload} style={styles.iconBtn} accessibilityLabel={t('refresh')}>
          <Ionicons name="refresh-outline" size={20} color={colors.text} />
        </Pressable>
      }
    >
      <PageTitle
        eyebrow={t('updatesEyebrow')}
        title={t('notificationsTitle')}
        subtitle={t('unreadCount', { count: data?.unread ?? 0 })}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {data?.unread ? (
        <PrimaryButton
          label={t('markAllRead')}
          icon="checkmark-done-outline"
          variant="secondary"
          size="sm"
          onPress={() => void markAll().catch(reload)}
        />
      ) : null}
      {!loading && !data?.items.length ? <Notice message={t('allCaughtUp')} /> : null}
      {data?.items.map(item => (
        <Pressable key={item._id} onPress={() => !item.readAt && void markRead(item._id).catch(reload)}>
          <SurfaceCard variant={item.readAt ? 'elevated' : 'tinted'} style={styles.card}>
            <View style={styles.topRow}>
              <View style={styles.titleRow}>
                {!item.readAt ? <View style={styles.unreadDot} /> : null}
                <AppText variant="label" color={item.readAt ? colors.textSecondary : colors.primaryDark}>
                  {item.title}
                </AppText>
              </View>
              <AppText variant="micro" color={colors.muted}>
                {new Date(item.createdAt).toLocaleDateString()}
              </AppText>
            </View>
            <AppText color={colors.textSecondary}>{item.body}</AppText>
            <AppText variant="caption" color={colors.muted}>
              {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </AppText>
          </SurfaceCard>
        </Pressable>
      ))}
      <PrimaryButton label={t('refresh')} variant="outline" icon="refresh-outline" onPress={reload} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  card: { padding: spacing.md, gap: 4 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  unreadDot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.primary }
});
