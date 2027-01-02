import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RoleGuard } from '@/components/RoleGuard';
import { StatusBadge } from '@/components/StatusBadge';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useResource } from '@/hooks/useResource';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { authenticatedRequest, resolveMediaUrl } from '@/services/api';
import { confirmAction } from '@/utils/confirm';
import { callPhoneNumber } from '@/utils/phone';
import { computeOrderWeightKg } from '@/utils/transport';
import type { OrderSummary, ProductSummary } from '@/types/marketplace';
import { colors, radius, spacing } from '@/theme/tokens';

export default function FarmerHome() {
  return (
    <RoleGuard role="farmer">
      <FarmerDashboard />
    </RoleGuard>
  );
}

const productStatusPalette = {
  active: { bg: colors.successSoft, fg: colors.primaryDark, label: 'Active' },
  pending: { bg: colors.accentSoft, fg: '#7D5100', label: 'In review' },
  rejected: { bg: colors.dangerSoft, fg: colors.danger, label: 'Rejected' },
  draft: { bg: colors.surfaceMuted, fg: colors.muted, label: 'Archived' }
} as const;

function FarmerDashboard() {
  const { user, signOut } = useSession();
  const { t, tStatus, tCategory } = useLanguage();
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [listingOrderId, setListingOrderId] = useState<string | null>(null);
  const products = useResource<{ items: ProductSummary[] }>('/products/mine');
  const orders = useResource<{ items: OrderSummary[] }>('/orders');
  const market = useResource<{
    summary?: { activeListings: number; totalOrders90d: number; totalVolumeEtb90d: number };
    prices: Array<{ category: string; unit: string; averagePrice: number; listingCount: number }>;
  }>(
    `/market/insights${
      user?.region
        ? `?region=${encodeURIComponent(user.region)}${user.zone ? `&zone=${encodeURIComponent(user.zone)}` : ''}`
        : ''
    }`
  );

  const pendingOrders = orders.data?.items.filter(order => order.status === 'requested').length ?? 0;
  const listed = products.data?.items.filter(product => product.status === 'active').length ?? 0;
  const completedOrders = orders.data?.items.filter(order => order.status === 'completed') ?? [];
  const farmerEarnings = completedOrders.reduce((total, order) => total + (order.farmerEarnings ?? 0), 0);
  const totalCommissionPaid = completedOrders.reduce((total, order) => total + (order.commissionAmount ?? 0), 0);

  return (
    <AppScreen
      headerTitle="Agri Connect"
      rightAction={
        <View style={styles.headerIcons}>
          <Pressable
            onPress={() => {
              products.reload();
              orders.reload();
              market.reload();
            }}
            accessibilityRole="button"
            accessibilityLabel="Refresh dashboard"
            style={styles.iconBtn}
          >
            <Ionicons name="refresh-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/notifications')}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={styles.iconBtn}
          >
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/profile')}
            accessibilityRole="button"
            accessibilityLabel="Profile"
            style={styles.iconBtn}
          >
            <Ionicons name="person-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
      }
    >
      <View style={styles.heroRow}>
        <View style={styles.heroText}>
          <AppText variant="caption" color={colors.muted}>
            {t('farmerWorkspace')}
          </AppText>
          <AppText variant="heading">{t('helloUser', { name: user?.fullName ?? '' })}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {user?.farmName || t('farmerWorkspace')}{user?.region ? ` · ${user.region}` : ''}
          </AppText>
        </View>
        <View style={[styles.verifyPill, user?.accountStatus === 'verified' ? styles.verifiedPill : styles.pendingPill]}>
          <Ionicons
            name={user?.accountStatus === 'verified' ? 'shield-checkmark' : 'time-outline'}
            size={14}
            color={user?.accountStatus === 'verified' ? colors.primaryDark : '#7D5100'}
          />
          <AppText
            variant="micro"
            color={user?.accountStatus === 'verified' ? colors.primaryDark : '#7D5100'}
          >
            {tStatus(user?.accountStatus ?? 'pending').toUpperCase()}
          </AppText>
        </View>
      </View>

      {user?.accountStatus !== 'verified' ? (
        <Notice
          tone="warning"
          message={t('pendingFarmerNotice')}
        />
      ) : null}
      {actionError ? <Notice tone="error" message={actionError} /> : null}
      {actionSuccess ? <Notice tone="success" message={actionSuccess} /> : null}

      <View style={styles.kpiRow}>
        <SurfaceCard style={styles.kpiCard}>
          <View style={[styles.kpiIcon, { backgroundColor: colors.successSoft }]}>
            <Ionicons name="leaf-outline" size={18} color={colors.primary} />
          </View>
          <AppText variant="heading">{listed}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {t('activeListings')}
          </AppText>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCard}>
          <View style={[styles.kpiIcon, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="receipt-outline" size={18} color={colors.accent} />
          </View>
          <AppText variant="heading">{pendingOrders}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {t('newOrders')}
          </AppText>
        </SurfaceCard>
      </View>

      <SurfaceCard variant="tinted" style={styles.earningsCard}>
        <View style={styles.earningsTop}>
          <View>
            <AppText variant="caption" color={colors.primaryDark}>
              {t('completedSalesTitle')}
            </AppText>
            <AppText variant="display" color={colors.primaryDark}>
              {farmerEarnings.toLocaleString()} {t('etb')}
            </AppText>
          </View>
          <View style={styles.earningsBadge}>
            <Ionicons name="trending-up" size={22} color={colors.primary} />
          </View>
        </View>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('completedOrdersCommissionNote', {
            count: completedOrders.length,
            commission: totalCommissionPaid.toLocaleString()
          })}
        </AppText>
      </SurfaceCard>

      <View style={styles.actionStack}>
        <PrimaryButton
          label={t('addProduct')}
          icon="add-circle-outline"
          onPress={() => router.push('/farmer-new-product')}
        />
        <View style={styles.quickGrid}>
          <Pressable onPress={() => router.push('/orders')} style={styles.quickTile}>
            <Ionicons name="bag-handle-outline" size={20} color={colors.primary} />
            <AppText variant="label" color={colors.text}>{t('orders')}</AppText>
          </Pressable>
          <Pressable onPress={() => router.push('/messages')} style={styles.quickTile}>
            <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.primary} />
            <AppText variant="label" color={colors.text}>{t('messages')}</AppText>
          </Pressable>
          <Pressable onPress={() => router.push('/notifications')} style={styles.quickTile}>
            <Ionicons name="notifications-outline" size={20} color={colors.primary} />
            <AppText variant="label" color={colors.text}>{t('alerts')}</AppText>
          </Pressable>
          <Pressable onPress={() => router.push('/profile')} style={styles.quickTile}>
            <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
            <AppText variant="label" color={colors.text}>{t('profile')}</AppText>
          </Pressable>
        </View>
      </View>

      <PageTitle
        eyebrow={t('inventoryEyebrow')}
        title={t('myProducts')}
        subtitle={t('myProductsSub')}
      />
      {market.error ? <Notice message={market.error} /> : null}
      {products.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {products.error ? <Notice tone="error" message={products.error} /> : null}
      {!products.loading && !products.error && !products.data?.items.length ? (
        <Notice message={t('noProductsYet')} />
      ) : null}

      {products.data?.items.map(product => {
        const thumbUri = resolveMediaUrl(product.imageUrls?.[0]);
        const statusInfo = productStatusPalette[product.status ?? 'pending'];
        const benchmark = market.data?.prices.find(
          row =>
            row.category.toLowerCase() === product.category.toLowerCase() &&
            row.unit.toLowerCase() === product.unit.toLowerCase()
        );

        return (
          <SurfaceCard key={product._id} style={styles.productCard}>
            <View style={styles.productTop}>
              {thumbUri ? (
                <Image source={{ uri: thumbUri }} style={styles.productThumb} resizeMode="cover" />
              ) : (
                <View style={[styles.productThumb, styles.productThumbPlaceholder]}>
                  <Ionicons name="image-outline" size={24} color={colors.primary} />
                </View>
              )}
              <View style={styles.productInfo}>
                <View style={styles.productTitleRow}>
                  <AppText variant="title" numberOfLines={1} style={styles.productTitle}>
                    {product.name}
                  </AppText>
                  <View style={[styles.statusChip, { backgroundColor: statusInfo.bg }]}>
                    <AppText variant="micro" color={statusInfo.fg}>
                      {tStatus(product.status ?? 'pending').toUpperCase()}
                    </AppText>
                  </View>
                </View>
                <AppText variant="label" color={colors.primary}>
                  {product.pricePerUnit.toLocaleString()} {t('etb')} / {product.unit}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  {t('stockLabel', {
                    qty: product.quantityAvailable.toLocaleString(),
                    unit: product.unit,
                    category: tCategory(product.category)
                  })}
                </AppText>
              </View>
            </View>

            {product.quantityAvailable === 0 ? (
              <Notice tone="warning" message={t('outOfStockNotice')} />
            ) : null}

            {benchmark ? (
              <View style={styles.benchmarkPill}>
                <Ionicons name="analytics-outline" size={14} color={colors.info} />
                <AppText variant="caption" color={colors.info}>
                  {t('localAverageNote', {
                    avg: benchmark.averagePrice.toLocaleString(),
                    unit: product.unit,
                    count: benchmark.listingCount
                  })}
                </AppText>
              </View>
            ) : null}

            <View style={styles.productActions}>
              <PrimaryButton
                label={t('editListing')}
                icon="create-outline"
                variant="secondary"
                size="sm"
                style={styles.flexBtn}
                onPress={() => router.push(`/farmer-new-product?id=${product._id}`)}
              />
              {product.status !== 'draft' ? (
                <PrimaryButton
                  label={t('archive')}
                  icon="archive-outline"
                  variant="outline"
                  size="sm"
                  onPress={() =>
                    confirmAction(
                      t('archive'),
                      product.name,
                      t('archive'),
                      () => {
                        void authenticatedRequest(`/products/${product._id}`, { method: 'DELETE' })
                          .then(() => products.reload())
                          .catch(reason =>
                            setActionError(reason instanceof Error ? reason.message : 'Listing could not be archived')
                          );
                      }
                    )
                  }
                />
              ) : null}
            </View>
          </SurfaceCard>
        );
      })}

      <PageTitle
        title={t('recentOrders')}
        subtitle={t('recentOrdersSub')}
        right={
          <Pressable onPress={() => router.push('/orders')}>
            <AppText variant="caption" color={colors.primary}>
              {t('viewAll')}
            </AppText>
          </Pressable>
        }
      />
      {orders.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {orders.error ? <Notice tone="error" message={orders.error} /> : null}
      {!orders.loading && !orders.error && !orders.data?.items.length ? (
        <Notice message={t('noFarmerOrdersYet')} />
      ) : null}
      {orders.data?.items.slice(0, 10).map(order => {
        const assignedTransporter = order.delivery?.transporter ?? order.transporter;
        const orderWeightKg =
          order.weightKg && order.weightKg > 0
            ? order.weightKg
            : computeOrderWeightKg(order.quantity, order.unit);
        const orderKm = order.deliveryDistanceKm ?? order.delivery?.distanceKm ?? 0;
        const orderRate = order.deliveryRatePerKm ?? order.delivery?.ratePerKm ?? 0;
        const orderTransport = order.deliveryFee ?? order.delivery?.offeredFee ?? 0;
        const orderBuyerPct = order.buyerTransportPercent ?? order.delivery?.buyerSharePercent ?? 50;
        const readyToOneTapList = orderKm >= 50 && orderRate > 0;
        return (
        <SurfaceCard key={order._id} style={styles.orderRowCard}>
          <Pressable onPress={() => router.push('/orders')} style={styles.orderRowTop}>
            <AppText variant="label" style={styles.productTitle}>
              {order.productName}
            </AppText>
            <StatusBadge status={order.status} />
          </Pressable>
          <AppText variant="caption" color={colors.muted}>
            {order.quantity} {order.unit} ({orderWeightKg} kg) · {order.subtotal.toLocaleString()} {t('etb')} ·{' '}
            {order.paymentMethod === 'manual_transfer' ? t('bankManualTransfer') : t('cashOnDelivery')}
          </AppText>
          {orderTransport > 0 || orderKm > 0 ? (
            <AppText variant="caption" color={colors.info}>
              {t('totalTransportExtra')}: {orderTransport.toLocaleString()} {t('etb')} ({orderKm} km) · {t('buyerPaysLabel')} {orderBuyerPct}% / {t('farmerPaysLabel')} {100 - orderBuyerPct}%
            </AppText>
          ) : null}
          {order.commissionAmount !== undefined && order.farmerEarnings !== undefined ? (
            <AppText variant="caption" color={colors.primaryDark}>
              {t('yourNetCommission', {
                net: order.farmerEarnings.toLocaleString(),
                fee: order.commissionAmount.toLocaleString()
              })}
              {order.commissionRate !== undefined ? ` (${Math.round(order.commissionRate * 1000) / 10}%)` : ''}
            </AppText>
          ) : null}
          <AppText variant="caption" color={colors.textSecondary}>
            {t('buyerPrefix')}: {order.buyer?.fullName || t('buyerPrefix')} · {order.deliveryAddress}, {order.deliveryRegion}
          </AppText>
          {assignedTransporter ? (
            <View style={styles.transporterStrip}>
              <Ionicons name="car-outline" size={15} color={colors.primaryDark} />
              <AppText variant="caption" color={colors.primaryDark} style={styles.flexBtn}>
                {t('transporterAgreedBanner')}: {assignedTransporter.fullName}
                {assignedTransporter.vehicleType ? ` · ${assignedTransporter.vehicleType}` : ''}
                {assignedTransporter.phoneNumber ? ` · ${assignedTransporter.phoneNumber}` : ''}
              </AppText>
            </View>
          ) : null}
          {order.status === 'requested' ? (
            <View style={styles.productActions}>
              <PrimaryButton
                label={t('accept')}
                icon="checkmark-outline"
                size="sm"
                style={styles.flexBtn}
                onPress={() => {
                  setActionError('');
                  setActionSuccess('');
                  void authenticatedRequest(`/orders/${order._id}/decision`, {
                    method: 'PATCH',
                    body: JSON.stringify({ decision: 'accept' })
                  })
                    .then(() => {
                      orders.reload();
                      products.reload();
                    })
                    .catch(reason =>
                      setActionError(reason instanceof Error ? reason.message : 'Order could not be accepted')
                    );
                }}
              />
              <PrimaryButton
                label={t('reject')}
                variant="danger"
                size="sm"
                onPress={() =>
                  confirmAction(t('reject'), order.productName, t('reject'), () => {
                    setActionError('');
                    setActionSuccess('');
                    void authenticatedRequest(`/orders/${order._id}/decision`, {
                      method: 'PATCH',
                      body: JSON.stringify({ decision: 'reject' })
                    })
                      .then(() => orders.reload())
                      .catch(reason =>
                        setActionError(reason instanceof Error ? reason.message : 'Order could not be rejected')
                      );
                  })
                }
              />
            </View>
          ) : null}
          {order.status === 'accepted' || order.status === 'processing' ? (
            <View style={styles.productActions}>
              <PrimaryButton
                label={t('listPickupJobBtn')}
                icon="cube-outline"
                size="sm"
                style={styles.flexBtn}
                loading={listingOrderId === order._id}
                disabled={listingOrderId === order._id}
                onPress={() => {
                  if (!readyToOneTapList) {
                    router.push('/orders');
                    return;
                  }
                  setActionError('');
                  setActionSuccess('');
                  setListingOrderId(order._id);
                  void authenticatedRequest(`/orders/${order._id}/status`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      status: 'ready_for_pickup',
                      distanceKm: orderKm,
                      ratePerKm: orderRate,
                      buyerTransportPercent: orderBuyerPct
                    })
                  })
                    .then(() => {
                      setActionSuccess(`${order.productName}: ${t('listPickupJobBtn')}`);
                      orders.reload();
                    })
                    .catch(reason =>
                      setActionError(reason instanceof Error ? reason.message : 'Pickup job could not be listed')
                    )
                    .finally(() => setListingOrderId(null));
                }}
              />
              <PrimaryButton
                label={t('orders')}
                icon="options-outline"
                variant="outline"
                size="sm"
                onPress={() => router.push('/orders')}
              />
            </View>
          ) : null}
          <View style={styles.orderContactRow}>
            <PrimaryButton
              label={t('messages')}
              icon="chatbubble-outline"
              variant="secondary"
              size="sm"
              style={styles.contactBtn}
              onPress={() => router.push(`/messages/${order._id}`)}
            />
            {order.buyer?.phoneNumber ? (
              <PrimaryButton
                label={t('callBuyer')}
                icon="call-outline"
                variant="outline"
                size="sm"
                style={styles.contactBtn}
                onPress={() => void callPhoneNumber(order.buyer?.phoneNumber, 'buyer')}
              />
            ) : null}
            {assignedTransporter?.phoneNumber ? (
              <PrimaryButton
                label={t('callTransporter')}
                icon="car-outline"
                variant="outline"
                size="sm"
                style={styles.contactBtn}
                onPress={() => void callPhoneNumber(assignedTransporter.phoneNumber, 'transporter')}
              />
            ) : null}
          </View>
        </SurfaceCard>
      );})}

      <PrimaryButton label={t('signOut')} variant="ghost" icon="log-out-outline" onPress={() => void signOut()} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  headerIcons: { flexDirection: 'row', gap: spacing.xs },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  heroText: { flex: 1, gap: 2 },
  verifyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5
  },
  verifiedPill: { backgroundColor: colors.successSoft },
  pendingPill: { backgroundColor: colors.accentSoft },
  kpiRow: { flexDirection: 'row', gap: spacing.md },
  kpiCard: { flex: 1, gap: spacing.xs, padding: spacing.md },
  kpiIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2
  },
  earningsCard: { padding: spacing.lg, gap: spacing.xs },
  earningsTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  earningsBadge: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center'
  },
  actionStack: { gap: spacing.sm },
  quickGrid: { flexDirection: 'row', gap: spacing.sm },
  quickTile: {
    flex: 1,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6
  },
  productCard: { padding: spacing.md, gap: spacing.sm },
  productTop: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  productThumb: { width: 74, height: 74, borderRadius: radius.md, backgroundColor: colors.surface },
  productThumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  productInfo: { flex: 1, gap: 3 },
  productTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  productTitle: { flex: 1 },
  statusChip: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
  benchmarkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.infoSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6
  },
  productActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flexBtn: { flex: 1, minWidth: 130 },
  orderRowCard: { padding: spacing.md, gap: spacing.xs + 2 },
  orderRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  transporterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.successSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6
  },
  orderContactRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingTop: 2 },
  contactBtn: { flex: 1, minWidth: 115 }
});
