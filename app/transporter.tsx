import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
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
import { authenticatedRequest } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { callPhoneNumber } from '@/utils/phone';
import { colors, radius, spacing } from '@/theme/tokens';

interface DeliveryInfo {
  _id: string;
  isClosed?: boolean;
  weightKg?: number;
  pickupAddress: string;
  dropoffAddress: string;
  region: string;
  distanceKm?: number;
  ratePerKm?: number;
  offeredFee?: number;
  buyerSharePercent?: number;
  buyerTransportFee?: number;
  farmerTransportFee?: number;
  feeStatus?: string;
  requiresHandoverPin?: boolean;
  proofNote?: string;
  status: 'available' | 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'cancelled';
  order: {
    _id?: string;
    productName: string;
    quantity: number;
    unit: string;
    subtotal: number;
    deliveryDistanceKm?: number;
    deliveryRatePerKm?: number;
    weightKg?: number;
    deliveryFee?: number;
    buyerTransportPercent?: number;
    buyerTransportFee?: number;
    farmerTransportFee?: number;
    deliveryAddress: string;
    deliveryRegion: string;
    buyer?: { fullName: string; phoneNumber?: string; businessName?: string };
  };
  farmer: { fullName: string; phoneNumber: string; farmName?: string };
}

export default function TransporterHome() {
  return (
    <RoleGuard role="transporter">
      <TransporterDashboard />
    </RoleGuard>
  );
}

function TransporterDashboard() {
  const { user, signOut } = useSession();
  const { t, tStatus } = useLanguage();
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [feeInputs, setFeeInputs] = useState<Record<string, string>>({});
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const available = useResource<{ items: DeliveryInfo[] }>('/deliveries/available');
  const mine = useResource<{ items: DeliveryInfo[] }>('/deliveries/mine');

  async function claim(delivery: DeliveryInfo) {
    setActionError('');
    setActionSuccess('');
    const rawFee = feeInputs[delivery._id]?.trim();
    const deliveryFee = rawFee ? Number(rawFee) : undefined;
    if (rawFee && (!Number.isFinite(deliveryFee) || (deliveryFee ?? 0) < 0)) {
      setActionError('Enter a valid non-negative delivery fee in ETB.');
      return;
    }
    setClaimingId(delivery._id);
    try {
      await authenticatedRequest(`/deliveries/${delivery._id}/claim`, {
        method: 'POST',
        body: JSON.stringify(deliveryFee !== undefined ? { deliveryFee } : {})
      });
      setActionSuccess(t('deliveryAcceptedSuccess'));
      available.reload();
      mine.reload();
    } finally {
      setClaimingId(null);
    }
  }

  async function saveFee(delivery: DeliveryInfo) {
    setActionError('');
    setActionSuccess('');
    const rawFee = feeInputs[delivery._id]?.trim();
    const deliveryFee = Number(rawFee);
    if (!rawFee || !Number.isFinite(deliveryFee) || deliveryFee < 0) {
      setActionError('Enter a valid delivery fee in ETB.');
      return;
    }
    await authenticatedRequest(`/deliveries/${delivery._id}/fee`, {
      method: 'PATCH',
      body: JSON.stringify({ deliveryFee })
    });
    mine.reload();
  }

  async function advance(delivery: DeliveryInfo) {
    setActionError('');
    setActionSuccess('');
    const next = delivery.status === 'assigned' ? 'in_transit' : 'delivered';
    const handoverPin = pinInputs[delivery._id]?.trim();
    const proofNote = noteInputs[delivery._id]?.trim();
    if (next === 'delivered' && delivery.requiresHandoverPin && !/^\d{4}$/.test(handoverPin || '')) {
      setActionError('Enter the 4-digit buyer handover PIN to confirm delivery.');
      return;
    }
    setAdvancingId(delivery._id);
    try {
      await authenticatedRequest(`/deliveries/${delivery._id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: next,
          ...(next === 'delivered' && handoverPin ? { handoverPin } : {}),
          ...(next === 'delivered' && proofNote ? { proofNote } : {})
        })
      });
      available.reload();
      mine.reload();
    } finally {
      setAdvancingId(null);
    }
  }

  async function openRoute(delivery: DeliveryInfo) {
    const route = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(delivery.pickupAddress)}&destination=${encodeURIComponent(delivery.dropoffAddress)}`;
    try {
      await Linking.openURL(route);
    } catch {
      setActionError('A maps app could not be opened on this device.');
    }
  }

  const activeMineCount = mine.data?.items.filter(d => ['assigned', 'picked_up', 'in_transit'].includes(d.status)).length ?? 0;
  const openAvailableCount = available.data?.items.filter(d => !d.isClosed && d.status === 'available').length ?? 0;

  return (
    <AppScreen
      headerTitle={t('appName')}
      rightAction={
        <View style={styles.headerIcons}>
          <Pressable onPress={() => router.push('/messages')} style={styles.iconBtn} accessibilityLabel={t('messages')}>
            <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/notifications')} style={styles.iconBtn} accessibilityLabel={t('notificationsTitle')}>
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/profile')} style={styles.iconBtn} accessibilityLabel={t('profile')}>
            <Ionicons name="person-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
      }
    >
      <View style={styles.heroRow}>
        <View style={styles.heroText}>
          <AppText variant="caption" color={colors.muted}>{t('transporterDispatch')}</AppText>
          <AppText variant="heading">{t('helloUser', { name: user?.fullName ?? '' })}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {user?.vehicleType || t('roleTransporterTitle')}{user?.region ? ` · ${user.region}` : ''}
          </AppText>
        </View>
      </View>

      {actionError ? <Notice tone="error" message={actionError} /> : null}
      {actionSuccess ? <Notice tone="success" message={actionSuccess} /> : null}
      {user?.accountStatus !== 'verified' ? (
        <Notice
          tone="warning"
          message={t('pendingTransporterNotice')}
        />
      ) : null}

      <View style={styles.kpiRow}>
        <SurfaceCard style={styles.kpiCard}>
          <AppText variant="caption" color={colors.muted}>{t('availableDeliveries')}</AppText>
          <AppText variant="heading" color={colors.primary}>{openAvailableCount}</AppText>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCard}>
          <AppText variant="caption" color={colors.muted}>{t('activeRuns')}</AppText>
          <AppText variant="heading" color={colors.info}>{activeMineCount}</AppText>
        </SurfaceCard>
      </View>

      <View style={styles.quickRow}>
        <PrimaryButton
          label={t('refreshDeliveries')}
          icon="refresh-outline"
          variant="secondary"
          size="sm"
          style={styles.flexBtn}
          onPress={() => {
            available.reload();
            mine.reload();
          }}
        />
        <PrimaryButton
          label={t('profileAndAreas')}
          icon="shield-checkmark-outline"
          variant="outline"
          size="sm"
          style={styles.flexBtn}
          onPress={() => router.push('/profile')}
        />
      </View>

      <PageTitle eyebrow={t('transporterDispatch')} title={t('availableDeliveries')} />
      {available.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {available.error ? <Notice tone="error" message={available.error} /> : null}
      {!available.loading && !available.error && !available.data?.items.length ? (
        <Notice message={t('noDeliveriesAvailable')} />
      ) : null}
      {available.data?.items.map(delivery => {
        const isClosed = Boolean(delivery.isClosed || delivery.status !== 'available');
        const weightKg = delivery.weightKg ?? delivery.order.weightKg ?? delivery.order.quantity;
        const km = delivery.distanceKm ?? delivery.order.deliveryDistanceKm ?? 0;
        const rate = delivery.ratePerKm ?? delivery.order.deliveryRatePerKm ?? 0;
        const totalFee = delivery.offeredFee ?? delivery.order.deliveryFee ?? 0;
        const buyerPct = delivery.buyerSharePercent ?? delivery.order.buyerTransportPercent ?? 50;
        const buyerFee = delivery.buyerTransportFee ?? delivery.order.buyerTransportFee ?? 0;
        const farmerFee = delivery.farmerTransportFee ?? delivery.order.farmerTransportFee ?? 0;
        return (
        <SurfaceCard key={delivery._id} style={[styles.card, isClosed && styles.closedCard]}>
          <View style={styles.mineTop}>
            <AppText variant="title" style={styles.flexBtn}>
              {delivery.order.productName} · {delivery.order.quantity} {delivery.order.unit}
            </AppText>
            {isClosed ? (
              <View style={styles.closedBadge}>
                <AppText variant="micro" color={colors.danger}>
                  {t('closedBadge')}
                </AppText>
              </View>
            ) : null}
          </View>
          <View style={styles.routeBox}>
            <View style={styles.routeLine}>
              <Ionicons name="ellipse" size={10} color={colors.primary} />
              <AppText variant="caption" color={colors.textSecondary} style={styles.routeText}>
                {t('pickupLabel')}: {delivery.pickupAddress}
              </AppText>
            </View>
            <View style={styles.routeLine}>
              <Ionicons name="location" size={13} color={colors.accent} />
              <AppText variant="caption" color={colors.textSecondary} style={styles.routeText}>
                {t('dropoffLabel')}: {delivery.dropoffAddress}
              </AppText>
            </View>
          </View>
          {totalFee > 0 || km > 0 ? (
            <View style={styles.payoutBox}>
              <View style={styles.payoutTop}>
                <AppText variant="label" color={colors.primaryDark}>
                  {t('transportPayoutLabel')}: {totalFee.toLocaleString()} {t('etb')}
                </AppText>
                {km > 0 && rate > 0 ? (
                  <AppText variant="caption" color={colors.primary}>
                    {weightKg} kg · {km} km × {rate} {t('etb')}/100kg·km
                  </AppText>
                ) : null}
              </View>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('buyerPaysLabel')} {buyerPct}% ({buyerFee.toLocaleString()} {t('etb')}) · {t('farmerPaysLabel')} {100 - buyerPct}% ({farmerFee.toLocaleString()} {t('etb')})
              </AppText>
            </View>
          ) : null}
          <AppText variant="caption" color={colors.muted}>
            {t('farmerPrefix')}: {delivery.farmer?.farmName || delivery.farmer?.fullName} · {delivery.region}
          </AppText>
          {isClosed ? (
            <Notice tone="info" message={t('closedDeliveryNotice')} />
          ) : (
            <>
              <FormField
                label={t('quoteDeliveryFee')}
                value={feeInputs[delivery._id] ?? (totalFee ? String(totalFee) : '')}
                onChangeText={val => setFeeInputs(prev => ({ ...prev, [delivery._id]: val }))}
                keyboardType="numeric"
                placeholder="2500"
                icon="cash-outline"
              />
              <View style={styles.cardActions}>
                <PrimaryButton
                  label={t('mapsBtn')}
                  icon="map-outline"
                  variant="outline"
                  size="sm"
                  style={styles.halfBtn}
                  onPress={() => void openRoute(delivery)}
                />
                <PrimaryButton
                  label={t('callFarm')}
                  icon="call-outline"
                  variant="outline"
                  size="sm"
                  style={styles.halfBtn}
                  onPress={() => void callPhoneNumber(delivery.farmer?.phoneNumber, 'farmer')}
                />
              </View>
              <PrimaryButton
                label={t('acceptDelivery')}
                icon="checkmark-circle-outline"
                loading={claimingId === delivery._id}
                disabled={user?.accountStatus !== 'verified' || claimingId === delivery._id}
                onPress={() =>
                  void claim(delivery).catch(reason =>
                    setActionError(reason instanceof Error ? reason.message : 'Delivery could not be claimed')
                  )
                }
              />
              {user?.accountStatus !== 'verified' ? (
                <AppText variant="caption" color={colors.danger}>
                  {t('verifyTransporterFirst')}
                </AppText>
              ) : null}
            </>
          )}
        </SurfaceCard>
      );})}

      <PageTitle eyebrow={t('activeRuns')} title={t('assignedToMe')} />
      {mine.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {mine.error ? <Notice tone="error" message={mine.error} /> : null}
      {!mine.loading && !mine.error && !mine.data?.items.length ? (
        <Notice message={t('noAssignedDeliveries')} />
      ) : null}
      {mine.data?.items.map(delivery => {
        const weightKg = delivery.weightKg ?? delivery.order.weightKg ?? delivery.order.quantity;
        const km = delivery.distanceKm ?? delivery.order.deliveryDistanceKm ?? 0;
        const rate = delivery.ratePerKm ?? delivery.order.deliveryRatePerKm ?? 0;
        const totalFee = delivery.offeredFee ?? delivery.order.deliveryFee ?? 0;
        const stepIndex = delivery.status === 'delivered' ? 3 : delivery.status === 'in_transit' || delivery.status === 'picked_up' ? 2 : 1;
        return (
        <SurfaceCard key={delivery._id} style={styles.card}>
          <View style={styles.mineTop}>
            <AppText variant="title" style={styles.flexBtn}>
              {delivery.order.productName} · {delivery.order.quantity} {delivery.order.unit}
            </AppText>
            <View style={styles.statusChip}>
              <AppText variant="micro" color={colors.primaryDark}>
                {tStatus(delivery.status).toUpperCase()}
              </AppText>
            </View>
          </View>
          {delivery.status !== 'cancelled' ? (
            <View style={styles.progressRow}>
              <View style={styles.progressStep}>
                <View style={[styles.progressDot, stepIndex >= 1 && styles.progressDotActive]} />
                <AppText variant="micro" color={stepIndex >= 1 ? colors.primaryDark : colors.muted}>{t('stepAssigned')}</AppText>
              </View>
              <View style={[styles.progressLine, stepIndex >= 2 && styles.progressLineActive]} />
              <View style={styles.progressStep}>
                <View style={[styles.progressDot, stepIndex >= 2 && styles.progressDotActive]} />
                <AppText variant="micro" color={stepIndex >= 2 ? colors.primaryDark : colors.muted}>{t('stepInTransit')}</AppText>
              </View>
              <View style={[styles.progressLine, stepIndex >= 3 && styles.progressLineActive]} />
              <View style={styles.progressStep}>
                <View style={[styles.progressDot, stepIndex >= 3 && styles.progressDotActive]} />
                <AppText variant="micro" color={stepIndex >= 3 ? colors.primaryDark : colors.muted}>{t('stepDelivered')}</AppText>
              </View>
            </View>
          ) : null}
          <View style={styles.routeBox}>
            <View style={styles.routeLine}>
              <Ionicons name="ellipse" size={10} color={colors.primary} />
              <AppText variant="caption" color={colors.textSecondary} style={styles.routeText}>
                {delivery.pickupAddress}
              </AppText>
            </View>
            <View style={styles.routeLine}>
              <Ionicons name="location" size={13} color={colors.accent} />
              <AppText variant="caption" color={colors.textSecondary} style={styles.routeText}>
                {delivery.dropoffAddress}
              </AppText>
            </View>
          </View>
          {totalFee > 0 ? (
            <View style={styles.payoutBox}>
              <AppText variant="label" color={colors.primaryDark}>
                {t('transportPayoutLabel')}: {totalFee.toLocaleString()} {t('etb')}
                {km > 0 && rate > 0 ? ` (${weightKg} kg · ${km} km × ${rate} ${t('etb')}/100kg·km)` : ''}
              </AppText>
            </View>
          ) : null}
          {delivery.status === 'assigned' ? (
            <View style={styles.feeRow}>
              <View style={styles.flexBtn}>
                <FormField
                  label={t('updateDeliveryFee')}
                  value={feeInputs[delivery._id] ?? (delivery.offeredFee ? String(delivery.offeredFee) : '')}
                  onChangeText={val => setFeeInputs(prev => ({ ...prev, [delivery._id]: val }))}
                  keyboardType="numeric"
                  placeholder="2500"
                />
              </View>
              <PrimaryButton
                label={t('saveFee')}
                variant="secondary"
                size="sm"
                onPress={() =>
                  void saveFee(delivery).catch(reason =>
                    setActionError(reason instanceof Error ? reason.message : 'Fee could not be saved')
                  )
                }
              />
            </View>
          ) : null}
          {delivery.status === 'in_transit' || delivery.status === 'picked_up' ? (
            <View style={styles.pinBox}>
              <FormField
                label={delivery.requiresHandoverPin ? t('pinRequiredLabel') : t('pinOptionalLabel')}
                value={pinInputs[delivery._id] ?? ''}
                onChangeText={val => setPinInputs(prev => ({ ...prev, [delivery._id]: val }))}
                keyboardType="number-pad"
                maxLength={4}
                placeholder={t('askBuyerPinPlaceholder')}
                icon="key-outline"
              />
              <FormField
                label={t('deliveryNoteOptional')}
                value={noteInputs[delivery._id] ?? ''}
                onChangeText={val => setNoteInputs(prev => ({ ...prev, [delivery._id]: val }))}
                placeholder={t('handoverNoteLabel')}
              />
            </View>
          ) : null}
          {delivery.proofNote ? (
            <AppText variant="caption" color={colors.primaryDark}>
              {t('handoverNoteLabel')}: {delivery.proofNote}
            </AppText>
          ) : null}
          {delivery.status === 'cancelled' ? (
            <Notice tone="error" message={t('deliveryCancelledAdmin')} />
          ) : null}
          <View style={styles.cardActions}>
            <PrimaryButton
              label={t('mapsBtn')}
              icon="map-outline"
              variant="outline"
              size="sm"
              onPress={() => void openRoute(delivery)}
            />
            <PrimaryButton
              label={t('callFarm')}
              icon="call-outline"
              variant="outline"
              size="sm"
              onPress={() => void callPhoneNumber(delivery.farmer?.phoneNumber, 'farmer')}
            />
            {delivery.order.buyer?.phoneNumber ? (
              <PrimaryButton
                label={t('callBuyer')}
                icon="call-outline"
                variant="outline"
                size="sm"
                onPress={() => void callPhoneNumber(delivery.order.buyer?.phoneNumber, 'buyer')}
              />
            ) : null}
            {delivery.order._id ? (
              <PrimaryButton
                label={t('messages')}
                icon="chatbubble-outline"
                variant="secondary"
                size="sm"
                onPress={() => router.push(`/messages/${delivery.order._id}`)}
              />
            ) : null}
            {delivery.status !== 'delivered' && delivery.status !== 'cancelled' ? (
              <PrimaryButton
                label={delivery.status === 'assigned' ? t('pickupAndStartTransit') : t('confirmDeliveryBtn')}
                icon="arrow-forward-circle-outline"
                size="sm"
                loading={advancingId === delivery._id}
                disabled={advancingId === delivery._id}
                style={styles.flexBtn}
                onPress={() =>
                  void advance(delivery).catch(reason =>
                    setActionError(reason instanceof Error ? reason.message : 'Delivery status could not be updated')
                  )
                }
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
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroText: { gap: 2 },
  kpiRow: { flexDirection: 'row', gap: spacing.md },
  kpiCard: { flex: 1, padding: spacing.md, gap: 2 },
  quickRow: { flexDirection: 'row', gap: spacing.sm },
  flexBtn: { flex: 1 },
  card: { padding: spacing.md + 2, gap: spacing.sm },
  mineTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  statusChip: { backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  routeBox: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: spacing.sm + 2, gap: 6 },
  routeLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  routeText: { flex: 1 },
  feeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  pinBox: { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, padding: spacing.sm + 2, gap: spacing.xs },
  cardActions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  halfBtn: { flex: 1, minWidth: 110 },
  payoutBox: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    gap: 2
  },
  payoutTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  progressStep: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  progressDot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.borderStrong },
  progressDotActive: { backgroundColor: colors.primary },
  progressLine: { flex: 1, height: 2, backgroundColor: colors.border },
  progressLineActive: { backgroundColor: colors.primary },
  closedCard: { opacity: 0.78 },
  closedBadge: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4
  }
});
