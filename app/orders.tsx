import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RoleGuard } from '@/components/RoleGuard';
import { StatusBadge } from '@/components/StatusBadge';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useResource } from '@/hooks/useResource';
import { authenticatedRequest } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { confirmAction } from '@/utils/confirm';
import { callPhoneNumber } from '@/utils/phone';
import type { OrderSummary } from '@/types/marketplace';
import type { UserRole } from '@/types/account';
import { colors, radius, spacing } from '@/theme/tokens';

const orderRoles: UserRole[] = ['buyer', 'farmer', 'transporter', 'admin'];
type FilterTab = 'all' | 'active' | 'completed' | 'closed';

export default function OrdersScreen() {
  return (
    <RoleGuard role={orderRoles}>
      <OrdersList />
    </RoleGuard>
  );
}

function OrdersList() {
  const { t } = useLanguage();
  const { data, loading, error, reload } = useResource<{ items: OrderSummary[] }>('/orders');
  const [filter, setFilter] = useState<FilterTab>('all');

  const items = (data?.items ?? []).filter(order => {
    if (filter === 'active') return ['requested', 'accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered', 'disputed'].includes(order.status);
    if (filter === 'completed') return order.status === 'completed';
    if (filter === 'closed') return ['cancelled', 'rejected'].includes(order.status);
    return true;
  });

  return (
    <AppScreen
      headerTitle={t('orders')}
      showBack
      rightAction={
        <Pressable onPress={reload} style={styles.refreshIcon} accessibilityLabel={t('refresh')}>
          <Ionicons name="refresh-outline" size={20} color={colors.text} />
        </Pressable>
      }
    >
      <PageTitle
        eyebrow={t('marketplaceEyebrow')}
        title={t('orderTracking')}
        subtitle={t('ordersSubtitle')}
      />

      <View style={styles.filterTabs}>
        {(['all', 'active', 'completed', 'closed'] as const).map(tab => (
          <Pressable
            key={tab}
            onPress={() => setFilter(tab)}
            style={[styles.filterTab, filter === tab && styles.filterTabActive]}
          >
            <AppText variant="caption" color={filter === tab ? colors.white : colors.textSecondary} style={styles.filterLabel}>
              {tab === 'all'
                ? t('filterAll')
                : tab === 'active'
                  ? t('filterActive')
                  : tab === 'completed'
                    ? t('filterCompleted')
                    : t('filterClosed')}
            </AppText>
          </Pressable>
        ))}
      </View>

      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {!loading && !error && !items.length ? (
        <Notice message={t('noOrdersMatch')} />
      ) : null}

      {items.map(order => (
        <OrderCard key={order._id} order={order} onChanged={reload} />
      ))}

      <PrimaryButton label={t('refresh')} variant="outline" icon="refresh-outline" onPress={reload} />
    </AppScreen>
  );
}

function OrderCard({ order, onChanged }: { order: OrderSummary; onChanged: () => void }) {
  const { user } = useSession();
  const { t, tStatus } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error'>('success');
  const [distanceKm, setDistanceKm] = useState(order.deliveryDistanceKm ? String(order.deliveryDistanceKm) : '');
  const [ratePerKm, setRatePerKm] = useState(order.deliveryRatePerKm ? String(order.deliveryRatePerKm) : '18');
  const [buyerPercent, setBuyerPercent] = useState(
    order.buyerTransportPercent !== undefined ? String(order.buyerTransportPercent) : '50'
  );
  const [paymentMethod, setPaymentMethod] = useState<'cash_on_delivery' | 'manual_transfer'>(
    order.paymentMethod ?? 'manual_transfer'
  );
  const [proofUrl, setProofUrl] = useState('');
  const [showDispute, setShowDispute] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const participant = user?.role === 'buyer' || user?.role === 'farmer';
  const active = ['accepted', 'processing', 'ready_for_pickup', 'in_transit', 'delivered'].includes(order.status);

  const orderDistanceKm = order.deliveryDistanceKm ?? order.delivery?.distanceKm ?? 0;
  const orderRatePerKm = order.deliveryRatePerKm ?? order.delivery?.ratePerKm ?? 0;
  const orderTotalTransport = order.deliveryFee ?? order.delivery?.offeredFee ?? 0;
  const orderBuyerPercent = order.buyerTransportPercent ?? order.delivery?.buyerSharePercent ?? 50;
  const orderFarmerPercent = Math.round((100 - orderBuyerPercent) * 10) / 10;
  const orderBuyerShare =
    order.buyerTransportFee ?? order.delivery?.buyerTransportFee ?? Math.round(orderTotalTransport * (orderBuyerPercent / 100) * 100) / 100;
  const orderFarmerShare =
    order.farmerTransportFee ?? order.delivery?.farmerTransportFee ?? Math.round((orderTotalTransport - orderBuyerShare) * 100) / 100;
  const buyerTotalPayable = Math.round((order.subtotal + orderBuyerShare) * 100) / 100;

  const parsedKm = Number(distanceKm) || 0;
  const parsedRate = Number(ratePerKm) || 0;
  const parsedBuyerPct = Math.min(100, Math.max(0, Number(buyerPercent) || 0));
  const parsedFarmerPct = Math.round((100 - parsedBuyerPct) * 10) / 10;
  const draftTransportTotal = Math.round(Math.max(0, parsedKm) * Math.max(0, parsedRate) * 100) / 100;
  const draftBuyerShare = Math.round(draftTransportTotal * (parsedBuyerPct / 100) * 100) / 100;
  const draftFarmerShare = Math.round((draftTransportTotal - draftBuyerShare) * 100) / 100;
  const validTransportQuote = parsedKm > 0 && parsedRate > 0;

  async function act(path: string, method = 'POST', body?: unknown) {
    setBusy(true);
    setFeedback('');
    try {
      await authenticatedRequest(path, { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      setFeedbackTone('success');
      setFeedback('Order updated.');
      onChanged();
    } catch (reason) {
      setFeedbackTone('error');
      setFeedback(reason instanceof Error ? reason.message : 'The request could not be completed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.titleCol}>
          <AppText variant="title">{order.productName}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {order.quantity} {order.unit} × {order.unitPrice.toLocaleString()} {t('etb')}
          </AppText>
        </View>
        <StatusBadge status={order.status} />
      </View>

      <View style={styles.summaryGrid}>
        <View style={styles.summaryCell}>
          <AppText variant="micro" color={colors.muted}>{t('totalLabel')}</AppText>
          <AppText variant="label" color={colors.primaryDark}>{order.subtotal.toLocaleString()} {t('etb')}</AppText>
        </View>
        {orderTotalTransport > 0 ? (
          <View style={styles.summaryCell}>
            <AppText variant="micro" color={colors.muted}>{t('totalPayableLabel')}</AppText>
            <AppText variant="label" color={colors.primary}>
              {buyerTotalPayable.toLocaleString()} {t('etb')}
            </AppText>
          </View>
        ) : null}
        <View style={styles.summaryCell}>
          <AppText variant="micro" color={colors.muted}>{t('paymentLabel')}</AppText>
          <AppText variant="label" style={styles.cap}>
            {tStatus(order.paymentStatus)}
            {order.paymentMethod
              ? ` · ${order.paymentMethod === 'cash_on_delivery' ? t('cashOnDelivery') : t('manualTransfer')}`
              : ''}
          </AppText>
        </View>
        {user?.role === 'farmer' || user?.role === 'admin' ? (
          <>
            <View style={styles.summaryCell}>
              <AppText variant="micro" color={colors.muted}>
                {t('commissionLabel')}{order.commissionRate !== undefined ? ` (${Math.round(order.commissionRate * 1000) / 10}%)` : ''}
              </AppText>
              <AppText variant="label" color={user?.role === 'farmer' ? colors.danger : colors.primaryDark}>
                {user?.role === 'farmer' ? '-' : '+'}
                {(order.commissionAmount ?? 0).toLocaleString()} {t('etb')}
              </AppText>
            </View>
            <View style={styles.summaryCell}>
              <AppText variant="micro" color={colors.muted}>
                {user?.role === 'farmer' ? t('yourShareLabel') : t('farmerShareLabel')}
              </AppText>
              <AppText variant="label" color={colors.primary}>
                {Math.max(0, Math.round(((order.farmerEarnings ?? 0) - orderFarmerShare) * 100) / 100).toLocaleString()} {t('etb')}
              </AppText>
            </View>
          </>
        ) : null}
      </View>

      {orderTotalTransport > 0 ? (
        <View style={styles.splitCard}>
          <View style={styles.splitHead}>
            <View style={styles.pinRow}>
              <Ionicons name="navigate-outline" size={16} color={colors.info} />
              <AppText variant="label" color={colors.primaryDark}>
                {t('totalTransportExtra')}: {orderTotalTransport.toLocaleString()} {t('etb')}
              </AppText>
            </View>
            {orderDistanceKm > 0 && orderRatePerKm > 0 ? (
              <AppText variant="caption" color={colors.muted}>
                {orderDistanceKm} km × {orderRatePerKm} {t('etb')}/km
              </AppText>
            ) : null}
          </View>
          <View style={styles.splitBar}>
            <View style={[styles.splitBarBuyer, { flex: Math.max(orderBuyerPercent, 1) }]} />
            <View style={[styles.splitBarFarmer, { flex: Math.max(orderFarmerPercent, 1) }]} />
          </View>
          <View style={styles.splitLegend}>
            <AppText variant="caption" color={colors.info}>
              {t('buyerPaysLabel')} ({orderBuyerPercent}%): +{orderBuyerShare.toLocaleString()} {t('etb')}
            </AppText>
            <AppText variant="caption" color={colors.primaryDark}>
              {t('farmerPaysLabel')} ({orderFarmerPercent}%): -{orderFarmerShare.toLocaleString()} {t('etb')}
            </AppText>
          </View>
        </View>
      ) : null}

      {order.delivery?.transporter ? (
        <View style={styles.transporterCard}>
          <View style={styles.pinRow}>
            <Ionicons name="checkmark-circle" size={18} color={colors.primary} />
            <AppText variant="label" color={colors.primaryDark}>
              {t('transporterAgreedBanner')}
            </AppText>
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {order.delivery.transporter.fullName}
            {order.delivery.transporter.vehicleType ? ` · ${order.delivery.transporter.vehicleType}` : ''}
            {order.delivery.transporter.phoneNumber ? ` · ${order.delivery.transporter.phoneNumber}` : ''}
          </AppText>
        </View>
      ) : null}

      <View style={styles.infoRows}>
        <View style={styles.infoLine}>
          <Ionicons name="location-outline" size={15} color={colors.muted} />
          <AppText variant="caption" color={colors.textSecondary} style={styles.infoText}>
            {order.deliveryAddress}, {order.deliveryZone ? `${order.deliveryZone}, ` : ''}{order.deliveryRegion}
          </AppText>
        </View>
        {order.delivery ? (
          <View style={styles.infoLine}>
            <Ionicons name="car-outline" size={15} color={colors.muted} />
            <AppText variant="caption" color={colors.textSecondary} style={styles.infoText}>
              {t('transportLabel')}: {tStatus(order.delivery.status)}
              {order.delivery.transporter
                ? ` · ${order.delivery.transporter.fullName}${order.delivery.transporter.phoneNumber ? ` (${order.delivery.transporter.phoneNumber})` : ''}`
                : ''}
              {(order.deliveryFee ?? order.delivery.offeredFee ?? 0) > 0
                ? ` · ${t('deliveryFeeLabel')}: ${(order.deliveryFee ?? order.delivery.offeredFee ?? 0).toLocaleString()} ${t('etb')}`
                : ''}
            </AppText>
          </View>
        ) : null}
        {order.delivery?.proofNote ? (
          <View style={styles.infoLine}>
            <Ionicons name="document-text-outline" size={15} color={colors.primary} />
            <AppText variant="caption" color={colors.primaryDark} style={styles.infoText}>
              {t('handoverNoteLabel')}: {order.delivery.proofNote}
            </AppText>
          </View>
        ) : null}
        {user?.role === 'farmer' ? (
          <View style={styles.infoLine}>
            <Ionicons name="person-outline" size={15} color={colors.muted} />
            <AppText variant="caption" color={colors.textSecondary}>
              {t('buyerPrefix')}: {order.buyer?.fullName} · {order.buyer?.phoneNumber}
            </AppText>
          </View>
        ) : null}
        {user?.role === 'buyer' ? (
          <View style={styles.infoLine}>
            <Ionicons name="leaf-outline" size={15} color={colors.muted} />
            <AppText variant="caption" color={colors.textSecondary}>
              {t('farmerPrefix')}: {order.farmer?.farmName || order.farmer?.fullName} · {order.farmer?.phoneNumber}
            </AppText>
          </View>
        ) : null}
      </View>

      {participant ? (
        <View style={styles.btnRow}>
          <PrimaryButton
            label={t('messages')}
            icon="chatbubble-outline"
            variant="secondary"
            size="sm"
            style={styles.flexBtn}
            onPress={() => router.push(`/messages/${order._id}`)}
          />
          <PrimaryButton
            label={user?.role === 'farmer' ? t('callBuyer') : t('callFarm')}
            icon="call-outline"
            variant="outline"
            size="sm"
            style={styles.flexBtn}
            onPress={() =>
              void callPhoneNumber(
                user?.role === 'farmer' ? order.buyer?.phoneNumber : order.farmer?.phoneNumber,
                user?.role === 'farmer' ? 'buyer' : 'farmer'
              )
            }
          />
          {order.delivery?.transporter?.phoneNumber ? (
            <PrimaryButton
              label={t('callTransporter')}
              icon="car-outline"
              variant="outline"
              size="sm"
              style={styles.flexBtn}
              onPress={() => void callPhoneNumber(order.delivery?.transporter?.phoneNumber, 'transporter')}
            />
          ) : null}
        </View>
      ) : null}

      {feedback ? <Notice message={feedback} tone={feedbackTone} /> : null}

      {user?.role === 'farmer' && order.status === 'requested' ? (
        <View style={styles.btnRow}>
          <PrimaryButton
            label={t('acceptOrder')}
            icon="checkmark-outline"
            size="sm"
            style={styles.flexBtn}
            disabled={busy}
            onPress={() => void act(`/orders/${order._id}/decision`, 'PATCH', { decision: 'accept' })}
          />
          <PrimaryButton
            label={t('reject')}
            variant="danger"
            size="sm"
            disabled={busy}
            onPress={() =>
              confirmAction(
                t('reject'),
                order.productName,
                t('reject'),
                () => {
                  void act(`/orders/${order._id}/decision`, 'PATCH', { decision: 'reject' });
                }
              )
            }
          />
        </View>
      ) : null}

      {user?.role === 'buyer' && order.handoverPin && ['ready_for_pickup', 'in_transit'].includes(order.status) ? (
        <View style={styles.pinBanner}>
          <View style={styles.pinRow}>
            <Ionicons name="shield-checkmark" size={18} color={colors.primaryDark} />
            <AppText variant="label" color={colors.primaryDark}>
              {t('handoverPinLabel')}: {order.handoverPin}
            </AppText>
          </View>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('handoverPinHint')}
          </AppText>
        </View>
      ) : null}

      {user?.role === 'farmer' && (order.status === 'accepted' || order.status === 'processing') ? (
        <View style={styles.sectionBox}>
          <AppText variant="label" color={colors.primaryDark}>
            {t('transportCostSplitTitle')}
          </AppText>
          <View style={styles.kmRow}>
            <View style={styles.halfField}>
              <FormField
                label={t('distanceKmLabel')}
                value={distanceKm}
                onChangeText={setDistanceKm}
                keyboardType="decimal-pad"
                placeholder="95"
                icon="navigate-outline"
              />
            </View>
            <View style={styles.halfField}>
              <FormField
                label={t('ratePerKmLabel')}
                value={ratePerKm}
                onChangeText={setRatePerKm}
                keyboardType="decimal-pad"
                placeholder="18"
                icon="cash-outline"
              />
            </View>
          </View>
          <FormField
            label={`${t('buyerSharePercentLabel')} · ${t('farmerPaysLabel')}: ${parsedFarmerPct}%`}
            value={buyerPercent}
            onChangeText={setBuyerPercent}
            keyboardType="numeric"
            placeholder="50"
          />
          <View style={styles.percentChips}>
            {[25, 50, 75, 100].map(pct => {
              const selected = Math.round(parsedBuyerPct) === pct;
              return (
                <Pressable
                  key={pct}
                  onPress={() => setBuyerPercent(String(pct))}
                  style={[styles.pctChip, selected && styles.pctChipActive]}
                >
                  <AppText variant="caption" color={selected ? colors.white : colors.primaryDark}>
                    {t('buyerPaysLabel')} {pct}%
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.splitCard}>
            <AppText variant="label" color={colors.primaryDark}>
              {t('totalTransportExtra')}: {draftTransportTotal.toLocaleString()} {t('etb')}
            </AppText>
            <View style={styles.splitBar}>
              <View style={[styles.splitBarBuyer, { flex: Math.max(parsedBuyerPct, 1) }]} />
              <View style={[styles.splitBarFarmer, { flex: Math.max(parsedFarmerPct, 1) }]} />
            </View>
            <View style={styles.splitLegend}>
              <AppText variant="caption" color={colors.info}>
                {t('buyerPaysLabel')} ({parsedBuyerPct}%): +{draftBuyerShare.toLocaleString()} {t('etb')}
              </AppText>
              <AppText variant="caption" color={colors.primaryDark}>
                {t('farmerPaysLabel')} ({parsedFarmerPct}%): -{draftFarmerShare.toLocaleString()} {t('etb')}
              </AppText>
            </View>
          </View>

          <PrimaryButton
            label={t('listPickupJobBtn')}
            icon="cube-outline"
            disabled={busy || !validTransportQuote}
            onPress={() => {
              if (!validTransportQuote) {
                setFeedbackTone('error');
                setFeedback(t('enterDistanceRateError'));
                return;
              }
              void act(`/orders/${order._id}/status`, 'PATCH', {
                status: 'ready_for_pickup',
                distanceKm: parsedKm,
                ratePerKm: parsedRate,
                buyerTransportPercent: parsedBuyerPct
              });
            }}
          />
        </View>
      ) : null}

      {user?.role === 'buyer' && order.status === 'requested' ? (
        <View style={styles.sectionBox}>
          <AppText variant="caption" color={colors.textSecondary}>
            {t('waitingFarmerAcceptance', {
              method: order.paymentMethod === 'manual_transfer' ? t('manualTransfer') : t('cashOnDelivery')
            })}
          </AppText>
          <PrimaryButton
            label={t('cancelRequest')}
            variant="outline"
            size="sm"
            disabled={busy}
            onPress={() =>
              confirmAction(
                t('cancelRequest'),
                order.productName,
                t('cancel'),
                () => {
                  void act(`/orders/${order._id}/cancel`);
                }
              )
            }
          />
        </View>
      ) : null}

      {user?.role === 'buyer' && order.status === 'delivered' ? (
        <View style={styles.sectionBox}>
          {order.paymentStatus !== 'verified' ? (
            <Notice
              tone="info"
              message={t('verifyPaymentBeforeConfirm')}
            />
          ) : null}
          <PrimaryButton
            label={t('confirmDeliveryReceived')}
            icon="checkmark-done-outline"
            disabled={busy || order.paymentStatus !== 'verified'}
            onPress={() => void act(`/orders/${order._id}/confirm-delivery`)}
          />
        </View>
      ) : null}

      {user?.role === 'buyer' && active && order.paymentStatus === 'unpaid' ? (
        <View style={styles.sectionBox}>
          <AppText variant="label">{t('submitPaymentRecord')}</AppText>
          <View style={styles.paymentTabs}>
            <Pressable
              disabled={order.status !== 'delivered'}
              onPress={() => setPaymentMethod('cash_on_delivery')}
              style={[
                styles.payOption,
                paymentMethod === 'cash_on_delivery' && order.status === 'delivered' && styles.payOptionActive,
                order.status !== 'delivered' && styles.payOptionDisabled
              ]}
            >
              <AppText
                variant="caption"
                color={
                  order.status === 'delivered' && paymentMethod === 'cash_on_delivery'
                    ? colors.white
                    : colors.textSecondary
                }
              >
                {t('cashOnDelivery')}{order.status !== 'delivered' ? ` ${t('afterDeliverySuffix')}` : ''}
              </AppText>
            </Pressable>
            <Pressable
              onPress={() => setPaymentMethod('manual_transfer')}
              style={[styles.payOption, paymentMethod === 'manual_transfer' && styles.payOptionActive]}
            >
              <AppText
                variant="caption"
                color={paymentMethod === 'manual_transfer' ? colors.white : colors.textSecondary}
              >
                {t('manualTransfer')}
              </AppText>
            </Pressable>
          </View>
          {paymentMethod === 'manual_transfer' ? (
            <FormField
              label={t('transferRefOrUrl')}
              value={proofUrl}
              onChangeText={setProofUrl}
              autoCapitalize="none"
              placeholder="CBE-FT26123456"
            />
          ) : null}
          <PrimaryButton
            label={t('submitPaymentRecord')}
            size="sm"
            disabled={
              busy ||
              (paymentMethod === 'manual_transfer' && !proofUrl) ||
              (paymentMethod === 'cash_on_delivery' && order.status !== 'delivered')
            }
            onPress={() =>
              void act(`/payments/orders/${order._id}`, 'POST', {
                method: paymentMethod,
                ...(proofUrl ? { proofUrl } : {})
              })
            }
          />
          <AppText variant="caption" color={colors.muted}>
            {t('paymentVerifyNote')}
          </AppText>
        </View>
      ) : null}

      {user?.role === 'buyer' && order.status === 'completed' && !order.reviewed ? (
        <View style={styles.sectionBox}>
          <AppText variant="label">{t('rateThisOrder')}</AppText>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map(value => (
              <Pressable key={value} onPress={() => setRating(value)} style={styles.starBtn}>
                <Ionicons name={value <= rating ? 'star' : 'star-outline'} size={24} color={colors.accent} />
              </Pressable>
            ))}
          </View>
          <FormField label={t('commentOptional')} value={reviewComment} onChangeText={setReviewComment} multiline />
          <PrimaryButton
            label={t('submitReview')}
            size="sm"
            disabled={busy}
            onPress={() =>
              void act('/reviews', 'POST', {
                orderId: order._id,
                rating,
                ...(reviewComment.trim() ? { comment: reviewComment.trim() } : {})
              })
            }
          />
        </View>
      ) : null}

      {user?.role === 'buyer' && order.reviewed ? (
        <AppText variant="caption" color={colors.primary}>
          {t('reviewSubmitted')}
        </AppText>
      ) : null}

      {participant && active ? (
        <View style={styles.disputeWrap}>
          <Pressable onPress={() => setShowDispute(value => !value)} style={styles.disputeToggle}>
            <Ionicons name="flag-outline" size={14} color={colors.muted} />
            <AppText variant="caption" color={colors.muted}>
              {showDispute ? t('hideDisputeForm') : t('needHelpDispute')}
            </AppText>
          </Pressable>
          {showDispute ? (
            <View style={styles.sectionBox}>
              <FormField
                label={t('disputeReasonLabel')}
                value={disputeReason}
                onChangeText={setDisputeReason}
                multiline
              />
              <PrimaryButton
                label={t('openDispute')}
                variant="danger"
                size="sm"
                disabled={busy || disputeReason.trim().length < 10}
                onPress={() => void act(`/orders/${order._id}/dispute`, 'POST', { reason: disputeReason })}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  refreshIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  filterTabs: { flexDirection: 'row', gap: spacing.xs },
  filterTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border
  },
  filterTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterLabel: { fontWeight: '700', fontSize: 11 },
  card: { padding: spacing.md + 2, gap: spacing.sm + 2 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  titleCol: { flex: 1, gap: 2 },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    gap: spacing.md
  },
  summaryCell: { flexGrow: 1, flexBasis: '42%', minWidth: 120, gap: 2 },
  cap: { textTransform: 'capitalize' },
  infoRows: { gap: 4 },
  infoLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { flex: 1 },
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flexBtn: { flex: 1, minWidth: 125 },
  kmRow: { flexDirection: 'row', gap: spacing.sm },
  halfField: { flex: 1 },
  percentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pctChip: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 5
  },
  pctChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  splitCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    gap: 6
  },
  splitHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  splitBar: { flexDirection: 'row', height: 8, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
  splitBarBuyer: { backgroundColor: colors.info },
  splitBarFarmer: { backgroundColor: colors.primary },
  splitLegend: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  transporterCard: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.surfaceStrong,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    gap: 3
  },
  sectionBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm
  },
  paymentTabs: { flexDirection: 'row', gap: spacing.xs },
  payOption: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.white,
    alignItems: 'center'
  },
  payOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  payOptionDisabled: { opacity: 0.5 },
  stars: { flexDirection: 'row', gap: spacing.xs },
  starBtn: { padding: 4 },
  pinBanner: {
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.surfaceStrong,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4
  },
  pinRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  disputeWrap: { gap: spacing.xs },
  disputeToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4 }
});
