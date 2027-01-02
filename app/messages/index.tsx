import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { StatusBadge } from '@/components/StatusBadge';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useResource } from '@/hooks/useResource';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import type { OrderSummary } from '@/types/marketplace';
import { colors, radius, spacing } from '@/theme/tokens';

export default function MessageThreadsPage() {
  const { user } = useSession();
  const { t } = useLanguage();
  const { data, loading, error } = useResource<{ items: OrderSummary[] }>('/orders');

  return (
    <AppScreen headerTitle={t('messages')} showBack>
      <PageTitle
        eyebrow={t('communicationEyebrow')}
        title={t('orderConversations')}
        subtitle={t('conversationsSub')}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {!loading && !error && !data?.items.length ? (
        <Notice message={t('noConversationsYet')} />
      ) : null}
      {data?.items.map(order => (
        <Pressable key={order._id} onPress={() => router.push(`/messages/${order._id}`)}>
          <SurfaceCard style={styles.card}>
            <View style={styles.row}>
              <View style={styles.avatar}>
                <Ionicons name="chatbubbles-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.meta}>
                <View style={styles.topRow}>
                  <AppText variant="title" numberOfLines={1} style={styles.title}>
                    {order.productName}
                  </AppText>
                  <StatusBadge status={order.status} />
                </View>
                <AppText variant="caption" color={colors.muted}>
                  {user?.role === 'transporter'
                    ? `${t('farmerPrefix')}: ${order.farmer?.farmName || order.farmer?.fullName} · ${t('buyerPrefix')}: ${order.buyer?.fullName}`
                    : `${
                        user?.role === 'buyer'
                          ? `${t('farmerPrefix')}: ${order.farmer?.farmName || order.farmer?.fullName}`
                          : `${t('buyerPrefix')}: ${order.buyer?.fullName}`
                      }${order.delivery?.transporter ? ` · ${t('transporterPrefix')}: ${order.delivery.transporter.fullName}` : ''}`}
                </AppText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>
          </SurfaceCard>
        </Pressable>
      ))}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  meta: { flex: 1, gap: 4 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  title: { flex: 1 }
});
