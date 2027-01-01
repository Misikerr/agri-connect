import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RoleGuard } from '@/components/RoleGuard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useResource } from '@/hooks/useResource';
import { authenticatedRequest, resolveMediaUrl } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { confirmAction } from '@/utils/confirm';
import { colors, radius, spacing } from '@/theme/tokens';

interface AdminOverview {
  users: number;
  farmers: number;
  buyers: number;
  transporters: number;
  products: number;
  activeOrders: number;
  completedOrders: number;
  commissionTotal: number;
  pendingVerifications: number;
  pendingProducts: number;
  disputes: number;
}
interface UserRow {
  _id: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  role: string;
  accountStatus: string;
  region?: string;
  farmName?: string;
  businessName?: string;
  verificationDocUrl?: string;
  verificationDocLabel?: string;
}
interface AdminProduct {
  _id: string;
  name: string;
  category?: string;
  description?: string;
  pricePerUnit: number;
  unit: string;
  imageUrls?: string[];
  farmer?: { fullName: string; phoneNumber: string };
}
interface AdminPayment {
  _id: string;
  amount: number;
  method: string;
  status: string;
  proofUrl?: string;
  buyer?: { fullName: string };
  order?: { productName: string; status: string };
}
interface AdminDispute {
  _id: string;
  productName: string;
  subtotal: number;
  paymentStatus: string;
  disputePreviousStatus?: string;
  disputeReason?: string;
  buyer?: { fullName: string };
  farmer?: { fullName: string };
}
interface AdminAuditEvent {
  _id: string;
  action: string;
  resource: string;
  resourceId: string;
  createdAt: string;
  actor?: { fullName: string };
}
interface AdminOrder {
  _id: string;
  productName: string;
  subtotal: number;
  commissionRate?: number;
  commissionAmount?: number;
  farmerEarnings?: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
  buyer?: { fullName: string };
  farmer?: { fullName: string };
}
interface AdminSettings { commissionRate: number }

type AdminSection = 'all' | 'accounts' | 'products' | 'payments' | 'disputes' | 'orders';

export default function AdminHome() {
  return (
    <RoleGuard role="admin">
      <AdminDashboard />
    </RoleGuard>
  );
}

function AdminDashboard() {
  const { signOut } = useSession();
  const { t } = useLanguage();
  const [section, setSection] = useState<AdminSection>('all');
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'pending' | 'all' | 'verified' | 'suspended'>('pending');
  const [issuedResetInfo, setIssuedResetInfo] = useState('');
  const [refundReference, setRefundReference] = useState('');
  const [actionError, setActionError] = useState('');
  const [commissionPercent, setCommissionPercent] = useState('');

  const userParams = new URLSearchParams();
  if (userStatusFilter !== 'all') userParams.set('accountStatus', userStatusFilter);
  if (userSearch.trim()) userParams.set('q', userSearch.trim());

  const overview = useResource<AdminOverview>('/admin/overview');
  const users = useResource<{ items: UserRow[] }>(`/admin/users?${userParams.toString()}`);
  const products = useResource<{ items: AdminProduct[] }>('/admin/products?status=pending');
  const payments = useResource<{ items: AdminPayment[] }>('/admin/payments');
  const disputes = useResource<{ items: AdminDispute[] }>('/admin/disputes');
  const audit = useResource<{ items: AdminAuditEvent[] }>('/admin/audit?limit=20');
  const orders = useResource<{ items: AdminOrder[] }>('/orders');
  const settings = useResource<AdminSettings>('/admin/settings');

  const refresh = () => {
    overview.reload();
    users.reload();
    products.reload();
    payments.reload();
    disputes.reload();
    audit.reload();
    orders.reload();
    settings.reload();
  };

  useEffect(() => {
    if (settings.data) setCommissionPercent(String(settings.data.commissionRate * 100));
  }, [settings.data?.commissionRate]);

  async function action(path: string, body: unknown): Promise<boolean> {
    setActionError('');
    try {
      await authenticatedRequest(path, { method: 'PATCH', body: JSON.stringify(body) });
      refresh();
      return true;
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'The requested change could not be saved');
      return false;
    }
  }

  const showSection = (target: AdminSection) => section === 'all' || section === target;

  return (
    <AppScreen
      headerTitle={t('adminConsole')}
      rightAction={
        <View style={styles.headerIcons}>
          <Pressable onPress={refresh} style={styles.iconBtn} accessibilityLabel="Refresh dashboard">
            <Ionicons name="refresh-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/notifications')} style={styles.iconBtn} accessibilityLabel="Notifications">
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/profile')} style={styles.iconBtn} accessibilityLabel="Profile">
            <Ionicons name="person-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
      }
    >
      <PageTitle
        eyebrow="Administration"
        title={t('platformOverview')}
        subtitle="Review verification, product moderation, payments, and disputes."
      />

      {actionError ? <Notice tone="error" message={actionError} /> : null}
      {overview.error ? <Notice tone="error" message={overview.error} /> : null}
      {overview.loading ? <ActivityIndicator color={colors.primary} /> : null}

      {overview.data ? (
        <View style={styles.kpiGrid}>
          <SurfaceCard style={styles.kpiCard}>
            <AppText variant="micro" color={colors.muted}>USERS</AppText>
            <AppText variant="heading">{overview.data.users}</AppText>
            <AppText variant="caption" color={colors.muted}>
              F {overview.data.farmers} · B {overview.data.buyers} · T {overview.data.transporters}
            </AppText>
          </SurfaceCard>
          <SurfaceCard style={styles.kpiCard}>
            <AppText variant="micro" color={colors.muted}>MARKETPLACE</AppText>
            <AppText variant="heading">{overview.data.products}</AppText>
            <AppText variant="caption" color={colors.muted}>
              {overview.data.activeOrders} active · {overview.data.completedOrders} completed
            </AppText>
          </SurfaceCard>
          <SurfaceCard variant="tinted" style={styles.kpiCard}>
            <AppText variant="micro" color={colors.primaryDark}>COMMISSIONS</AppText>
            <AppText variant="heading" color={colors.primaryDark}>
              {overview.data.commissionTotal.toLocaleString()} ETB
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>Earned platform total</AppText>
          </SurfaceCard>
          <SurfaceCard style={styles.kpiCard}>
            <AppText variant="micro" color={colors.muted}>NEEDS ATTENTION</AppText>
            <AppText variant="heading" color={colors.accent}>
              {overview.data.pendingVerifications + overview.data.pendingProducts + overview.data.disputes}
            </AppText>
            <AppText variant="caption" color={colors.muted}>
              {overview.data.pendingVerifications} profiles · {overview.data.pendingProducts} products · {overview.data.disputes} disputes
            </AppText>
          </SurfaceCard>
        </View>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {(
          [
            ['all', 'All'],
            ['accounts', `Accounts (${users.data?.items.length ?? 0})`],
            ['products', `Products (${products.data?.items.length ?? 0})`],
            ['payments', 'Payments'],
            ['disputes', `Disputes (${disputes.data?.items.length ?? 0})`],
            ['orders', 'Orders & Audit']
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => setSection(key)}
            style={[styles.tab, section === key && styles.tabActive]}
          >
            <AppText variant="caption" color={section === key ? colors.white : colors.textSecondary} style={styles.tabText}>
              {label}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>

      {section === 'all' ? (
        <SurfaceCard>
          <PageTitle
            title="Commission settings"
            subtitle="Applies to new orders. Existing orders keep their original rate."
          />
          {settings.loading ? <ActivityIndicator color={colors.primary} /> : null}
          {settings.error ? <Notice tone="error" message={settings.error} /> : null}
          <FormField
            label="Commission percent (0–50%)"
            value={commissionPercent}
            onChangeText={setCommissionPercent}
            keyboardType="decimal-pad"
          />
          <PrimaryButton
            label="Save commission rate"
            size="sm"
            disabled={
              !commissionPercent ||
              !Number.isFinite(Number(commissionPercent)) ||
              Number(commissionPercent) < 0 ||
              Number(commissionPercent) > 50
            }
            onPress={() => void action('/admin/settings/commission', { commissionRate: Number(commissionPercent) / 100 })}
          />
        </SurfaceCard>
      ) : null}

      {showSection('accounts') ? (
        <>
          <PageTitle title="Accounts & trust verification" subtitle="Search users, review documents, verify/suspend, or issue recovery codes." />
          <SurfaceCard style={styles.card}>
            <FormField
              label="Search users"
              value={userSearch}
              onChangeText={setUserSearch}
              placeholder="Name, phone, email, farm, region…"
              icon="search-outline"
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
              {(['pending', 'all', 'verified', 'suspended'] as const).map(statusKey => (
                <Pressable
                  key={statusKey}
                  onPress={() => setUserStatusFilter(statusKey)}
                  style={[styles.tab, userStatusFilter === statusKey && styles.tabActive]}
                >
                  <AppText
                    variant="caption"
                    color={userStatusFilter === statusKey ? colors.white : colors.textSecondary}
                    style={styles.tabText}
                  >
                    {statusKey.toUpperCase()}
                  </AppText>
                </Pressable>
              ))}
            </ScrollView>
          </SurfaceCard>
          {issuedResetInfo ? <Notice tone="info" message={issuedResetInfo} /> : null}
          {users.loading ? <ActivityIndicator color={colors.primary} /> : null}
          {users.error ? <Notice tone="error" message={users.error} /> : null}
          {!users.loading && !users.error && users.data && !users.data.items.length ? (
            <Notice message="No matching accounts found." />
          ) : null}
          {users.data?.items.map(user => {
            const docUri = resolveMediaUrl(user.verificationDocUrl);
            return (
              <SurfaceCard key={user._id} style={styles.card}>
                <View style={styles.userHead}>
                  <AppText variant="title" style={styles.flexBtn}>{user.fullName}</AppText>
                  <View style={styles.statusTag}>
                    <AppText variant="micro" color={colors.primaryDark}>
                      {user.accountStatus.toUpperCase()}
                    </AppText>
                  </View>
                </View>
                <AppText variant="caption" color={colors.muted}>
                  {user.role.toUpperCase()} · {user.phoneNumber} · {user.region || 'Region not set'}
                </AppText>
                {user.farmName || user.businessName ? (
                  <AppText variant="caption" color={colors.textSecondary}>
                    {user.farmName || user.businessName}
                  </AppText>
                ) : null}
                {docUri ? (
                  <View style={styles.docBox}>
                    <AppText variant="caption" color={colors.primaryDark}>
                      Document: {user.verificationDocLabel || 'Verification attachment'}
                    </AppText>
                    <Image source={{ uri: docUri }} style={styles.docThumb} resizeMode="cover" />
                  </View>
                ) : null}
                <View style={styles.btnRow}>
                  {user.accountStatus !== 'verified' ? (
                    <PrimaryButton
                      label="Verify"
                      icon="checkmark-circle-outline"
                      size="sm"
                      style={styles.flexBtn}
                      onPress={() => void action(`/admin/users/${user._id}/status`, { accountStatus: 'verified' })}
                    />
                  ) : null}
                  {user.role !== 'admin' && user.accountStatus !== 'suspended' ? (
                    <PrimaryButton
                      label="Suspend"
                      variant="danger"
                      size="sm"
                      onPress={() =>
                        confirmAction(
                          'Suspend this account?',
                          'Active orders and deliveries must be resolved first. The account will lose access to Agri Connect.',
                          'Suspend',
                          () => {
                            void action(`/admin/users/${user._id}/status`, { accountStatus: 'suspended' });
                          }
                        )
                      }
                    />
                  ) : null}
                  {user.role !== 'admin' ? (
                    <PrimaryButton
                      label="Reset PIN"
                      variant="outline"
                      size="sm"
                      onPress={() => {
                        setActionError('');
                        setIssuedResetInfo('');
                        void authenticatedRequest<{ resetCode: string; expiresInMinutes: number }>(
                          `/admin/users/${user._id}/reset-code`,
                          { method: 'POST' }
                        )
                          .then(res =>
                            setIssuedResetInfo(
                              `Recovery code for ${user.fullName} (${user.phoneNumber}): ${res.resetCode} (expires in ${res.expiresInMinutes} min).`
                            )
                          )
                          .catch(reason =>
                            setActionError(reason instanceof Error ? reason.message : 'Could not issue recovery code')
                          );
                      }}
                    />
                  ) : null}
                </View>
              </SurfaceCard>
            );
          })}
        </>
      ) : null}

      {showSection('products') ? (
        <>
          <PageTitle title="Product moderation" />
          {products.loading ? <ActivityIndicator color={colors.primary} /> : null}
          {products.error ? <Notice tone="error" message={products.error} /> : null}
          {!products.loading && !products.error && products.data && !products.data.items.length ? (
            <Notice message="No product listings are waiting for review." />
          ) : null}
          {products.data?.items.map(product => {
            const thumb = resolveMediaUrl(product.imageUrls?.[0]);
            return (
              <SurfaceCard key={product._id} style={styles.card}>
                <View style={styles.productRow}>
                  {thumb ? (
                    <Image source={{ uri: thumb }} style={styles.productThumb} resizeMode="cover" />
                  ) : (
                    <View style={[styles.productThumb, styles.thumbPlaceholder]}>
                      <Ionicons name="image-outline" size={22} color={colors.primary} />
                    </View>
                  )}
                  <View style={styles.productMeta}>
                    <AppText variant="title">{product.name}</AppText>
                    <AppText variant="label" color={colors.primary}>
                      {product.pricePerUnit.toLocaleString()} ETB / {product.unit}
                    </AppText>
                    <AppText variant="caption" color={colors.muted}>
                      {product.farmer?.fullName}{product.category ? ` · ${product.category}` : ''}
                    </AppText>
                  </View>
                </View>
                {product.description ? (
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
                    {product.description}
                  </AppText>
                ) : null}
                <View style={styles.btnRow}>
                  <PrimaryButton
                    label="Approve listing"
                    icon="checkmark-outline"
                    size="sm"
                    style={styles.flexBtn}
                    onPress={() => void action(`/admin/products/${product._id}/moderation`, { status: 'active' })}
                  />
                  <PrimaryButton
                    label="Reject"
                    variant="danger"
                    size="sm"
                    onPress={() =>
                      confirmAction(
                        'Reject this listing?',
                        'The listing will stay out of the buyer marketplace. The farmer can edit and resubmit it.',
                        'Reject listing',
                        () => {
                          void action(`/admin/products/${product._id}/moderation`, { status: 'rejected' });
                        }
                      )
                    }
                  />
                </View>
              </SurfaceCard>
            );
          })}
        </>
      ) : null}

      {showSection('payments') ? (
        <>
          <PageTitle title="Payment review" subtitle="Verify settlement against provider or bank records." />
          {payments.loading ? <ActivityIndicator color={colors.primary} /> : null}
          {payments.error ? <Notice tone="error" message={payments.error} /> : null}
          {payments.data?.items
            .filter(payment => payment.status === 'submitted')
            .map(payment => (
              <SurfaceCard key={payment._id} style={styles.card}>
                <AppText variant="title">
                  {payment.order?.productName} · {payment.amount.toLocaleString()} ETB
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  {payment.method.replaceAll('_', ' ')} · {payment.buyer?.fullName}
                </AppText>
                {payment.proofUrl ? (
                  <AppText variant="caption" color={colors.info}>
                    Reference: {payment.proofUrl}
                  </AppText>
                ) : null}
                <View style={styles.btnRow}>
                  <PrimaryButton
                    label="Confirm payment"
                    size="sm"
                    style={styles.flexBtn}
                    onPress={() =>
                      confirmAction(
                        'Verify this payment?',
                        'Confirm that you checked the bank or provider settlement independently.',
                        'Verify payment',
                        () => {
                          void action(`/admin/payments/${payment._id}/review`, { status: 'verified' });
                        }
                      )
                    }
                  />
                  <PrimaryButton
                    label="Reject"
                    variant="danger"
                    size="sm"
                    onPress={() =>
                      confirmAction(
                        'Reject payment record?',
                        'The buyer can submit a corrected payment record for this order.',
                        'Reject',
                        () => {
                          void action(`/admin/payments/${payment._id}/review`, {
                            status: 'rejected',
                            reviewerNote: 'Settlement not confirmed'
                          });
                        }
                      )
                    }
                  />
                </View>
              </SurfaceCard>
            ))}
          {payments.data?.items
            .filter(payment => payment.status === 'verified' && payment.order?.status === 'disputed')
            .map(payment => (
              <SurfaceCard key={`refund-${payment._id}`} style={styles.card}>
                <AppText variant="title">Record refund · {payment.order?.productName}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  {payment.amount.toLocaleString()} ETB · {payment.buyer?.fullName}
                </AppText>
                <FormField label="Bank or provider refund reference" value={refundReference} onChangeText={setRefundReference} />
                <PrimaryButton
                  label="Record completed refund"
                  size="sm"
                  disabled={refundReference.trim().length < 3}
                  onPress={() =>
                    confirmAction(
                      'Record this completed refund?',
                      'Only continue after you have transferred the refund using your bank or payment provider.',
                      'Record refund',
                      () => {
                        void action(`/admin/payments/${payment._id}/refund`, {
                          refundReference: refundReference.trim()
                        }).then(saved => {
                          if (saved) setRefundReference('');
                        });
                      }
                    )
                  }
                />
              </SurfaceCard>
            ))}
        </>
      ) : null}

      {showSection('disputes') ? (
        <>
          <PageTitle title="Order disputes" />
          {disputes.loading ? <ActivityIndicator color={colors.primary} /> : null}
          {disputes.error ? <Notice tone="error" message={disputes.error} /> : null}
          {!disputes.loading && !disputes.error && disputes.data && !disputes.data.items.length ? (
            <Notice message="No open order disputes." />
          ) : null}
          {disputes.data?.items.map(dispute => (
            <SurfaceCard key={dispute._id} style={styles.card}>
              <AppText variant="title">
                {dispute.productName} · {dispute.subtotal.toLocaleString()} ETB
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                {dispute.buyer?.fullName} ↔ {dispute.farmer?.fullName}
              </AppText>
              <AppText>{dispute.disputeReason}</AppText>
              <AppText variant="caption" color={colors.muted}>
                Status before dispute: {dispute.disputePreviousStatus?.replaceAll('_', ' ') || 'unknown'}
              </AppText>
              <PrimaryButton
                label="Resolve: complete order"
                size="sm"
                disabled={dispute.paymentStatus !== 'verified' || dispute.disputePreviousStatus !== 'delivered'}
                onPress={() =>
                  confirmAction(
                    'Complete this order?',
                    'This closes the dispute and records a completed sale.',
                    'Complete order',
                    () => {
                      void action(`/admin/disputes/${dispute._id}/resolve`, { resolution: 'complete_order' });
                    }
                  )
                }
              />
              <View style={styles.btnRow}>
                <PrimaryButton
                  label="Resume order"
                  variant="secondary"
                  size="sm"
                  style={styles.flexBtn}
                  onPress={() =>
                    confirmAction(
                      'Resume this order?',
                      'The order will return to its status before the dispute was opened.',
                      'Resume order',
                      () => {
                        void action(`/admin/disputes/${dispute._id}/resolve`, { resolution: 'resume_order' });
                      }
                    )
                  }
                />
                <PrimaryButton
                  label="Cancel order"
                  variant="danger"
                  size="sm"
                  onPress={() =>
                    confirmAction(
                      'Cancel this disputed order?',
                      'The order will be closed. Stock is returned only if the goods are still at the farm; verified payments must be refunded first.',
                      'Cancel order',
                      () => {
                        void action(`/admin/disputes/${dispute._id}/resolve`, { resolution: 'cancel_order' });
                      }
                    )
                  }
                />
              </View>
            </SurfaceCard>
          ))}
        </>
      ) : null}

      {showSection('orders') ? (
        <>
          <PageTitle title="Recent platform orders" subtitle="Fulfillment and payment status across buyers and farmers." />
          {orders.loading ? <ActivityIndicator color={colors.primary} /> : null}
          {orders.error ? <Notice tone="error" message={orders.error} /> : null}
          {!orders.loading && !orders.error && orders.data && !orders.data.items.length ? (
            <Notice message="No platform orders have been placed yet." />
          ) : null}
          {orders.data?.items.slice(0, 30).map(order => (
            <SurfaceCard key={order._id} style={styles.card}>
              <AppText variant="title">
                {order.productName} · {order.subtotal.toLocaleString()} ETB
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {order.buyer?.fullName || 'Buyer'} → {order.farmer?.fullName || 'Farmer'}
              </AppText>
              {order.commissionAmount !== undefined && order.farmerEarnings !== undefined ? (
                <AppText variant="caption" color={colors.primaryDark}>
                  Commission: {order.commissionAmount.toLocaleString()} ETB
                  {order.commissionRate !== undefined ? ` (${Math.round(order.commissionRate * 1000) / 10}%)` : ''} · Farmer share:{' '}
                  {order.farmerEarnings.toLocaleString()} ETB
                </AppText>
              ) : null}
              <AppText variant="caption" color={colors.muted}>
                Order: {order.status.replaceAll('_', ' ')} · Payment: {order.paymentStatus} ·{' '}
                {new Date(order.createdAt).toLocaleDateString()}
              </AppText>
            </SurfaceCard>
          ))}

          <PageTitle title="Administrator audit trail" subtitle="Recent account, listing, payment, refund, and dispute actions." />
          {audit.loading ? <ActivityIndicator color={colors.primary} /> : null}
          {audit.error ? <Notice tone="error" message={audit.error} /> : null}
          {audit.data?.items.map(event => (
            <SurfaceCard key={event._id} style={styles.card}>
              <AppText variant="label">{event.action.replaceAll('_', ' ')}</AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {event.resource} · {event.resourceId} · {event.actor?.fullName || 'Administrator'}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                {new Date(event.createdAt).toLocaleString()}
              </AppText>
            </SurfaceCard>
          ))}
        </>
      ) : null}

      <PrimaryButton label="Refresh dashboard" variant="outline" icon="refresh-outline" onPress={refresh} />
      <PrimaryButton label="Sign out" variant="ghost" icon="log-out-outline" onPress={() => void signOut()} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  headerIcons: { flexDirection: 'row', gap: spacing.xs },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: { flexGrow: 1, flexBasis: '46%', minWidth: 150, padding: spacing.md, gap: 2 },
  tabs: { gap: spacing.xs, paddingVertical: 2 },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontWeight: '600' },
  card: { padding: spacing.md + 2, gap: spacing.sm },
  btnRow: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  flexBtn: { flex: 1 },
  userHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  statusTag: { backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  docBox: { gap: 6 },
  docThumb: { width: '100%', height: 140, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  productRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  productThumb: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.surface },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  productMeta: { flex: 1, gap: 2 }
});
