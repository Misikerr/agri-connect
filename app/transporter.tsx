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
  pickupAddress: string;
  dropoffAddress: string;
  region: string;
  offeredFee?: number;
  feeStatus?: string;
  requiresHandoverPin?: boolean;
  proofNote?: string;
  status: 'available' | 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'cancelled';
  order: {
    productName: string;
    quantity: number;
    unit: string;
    subtotal: number;
    deliveryFee?: number;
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
  const { t } = useLanguage();
  const [actionError, setActionError] = useState('');
  const [feeInputs, setFeeInputs] = useState<Record<string, string>>({});
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [noteInputs, setNoteInputs] = useState<Record<string, string>>({});
  const available = useResource<{ items: DeliveryInfo[] }>('/deliveries/available');
  const mine = useResource<{ items: DeliveryInfo[] }>('/deliveries/mine');

  async function claim(delivery: DeliveryInfo) {
    setActionError('');
    const rawFee = feeInputs[delivery._id]?.trim();
    const deliveryFee = rawFee ? Number(rawFee) : undefined;
    if (rawFee && (!Number.isFinite(deliveryFee) || (deliveryFee ?? 0) < 0)) {
      setActionError('Enter a valid non-negative delivery fee in ETB.');
      return;
    }
    await authenticatedRequest(`/deliveries/${delivery._id}/claim`, {
      method: 'POST',
      body: JSON.stringify(deliveryFee !== undefined ? { deliveryFee } : {})
    });
    available.reload();
    mine.reload();
  }

  async function saveFee(delivery: DeliveryInfo) {
    setActionError('');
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
    const next = delivery.status === 'assigned' ? 'in_transit' : 'delivered';
    const handoverPin = pinInputs[delivery._id]?.trim();
    const proofNote = noteInputs[delivery._id]?.trim();
    if (next === 'delivered' && delivery.requiresHandoverPin && !/^\d{4}$/.test(handoverPin || '')) {
      setActionError('Enter the 4-digit buyer handover PIN to confirm delivery.');
      return;
    }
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

  return (
    <AppScreen
      headerTitle="Agri Connect"
      rightAction={
        <View style={styles.headerIcons}>
          <Pressable onPress={() => router.push('/notifications')} style={styles.iconBtn} accessibilityLabel="Notifications">
            <Ionicons name="notifications-outline" size={20} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => router.push('/profile')} style={styles.iconBtn} accessibilityLabel="Profile">
            <Ionicons name="person-outline" size={20} color={colors.text} />
          </Pressable>
        </View>
      }
    >
      <View style={styles.heroRow}>
        <View style={styles.heroText}>
          <AppText variant="caption" color={colors.muted}>{t('transporterDispatch')}</AppText>
          <AppText variant="heading">Hello, {user?.fullName}</AppText>
          <AppText variant="caption" color={colors.muted}>
            {user?.vehicleType || 'Vehicle'} · {user?.region || 'Service area not set'}
          </AppText>
        </View>
      </View>

      {actionError ? <Notice tone="error" message={actionError} /> : null}
      {user?.accountStatus !== 'verified' ? (
        <Notice
          tone="warning"
          message="Your transporter profile is pending verification. Upload your license in Profile; claiming is restricted until verified."
        />
      ) : null}
      {!user?.region && !user?.operatingAreas?.length ? (
        <Notice message="Set your service region in Profile to see matching delivery requests." />
      ) : null}

      <View style={styles.kpiRow}>
        <SurfaceCard style={styles.kpiCard}>
          <AppText variant="caption" color={colors.muted}>{t('availableDeliveries')}</AppText>
          <AppText variant="heading" color={colors.primary}>{available.data?.items.length ?? 0}</AppText>
        </SurfaceCard>
        <SurfaceCard style={styles.kpiCard}>
          <AppText variant="caption" color={colors.muted}>Active runs</AppText>
          <AppText variant="heading" color={colors.info}>{activeMineCount}</AppText>
        </SurfaceCard>
      </View>

      <View style={styles.quickRow}>
        <PrimaryButton
          label="Refresh deliveries"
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
          label="Profile & areas"
          icon="shield-checkmark-outline"
          variant="outline"
          size="sm"
          style={styles.flexBtn}
          onPress={() => router.push('/profile')}
        />
      </View>

      <PageTitle eyebrow="Dispatch" title={t('availableDeliveries')} />
      {available.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {available.error ? <Notice tone="error" message={available.error} /> : null}
      {!available.loading && !available.error && !available.data?.items.length ? (
        <Notice message="No deliveries are available right now." />
      ) : null}
      {available.data?.items.map(delivery => (
        <SurfaceCard key={delivery._id} style={styles.card}>
          <AppText variant="title">
            {delivery.order.productName} · {delivery.order.quantity} {delivery.order.unit}
          </AppText>
          <View style={styles.routeBox}>
            <View style={styles.routeLine}>
              <Ionicons name="ellipse" size={10} color={colors.primary} />
              <AppText variant="caption" color={colors.textSecondary} style={styles.routeText}>
                Pickup: {delivery.pickupAddress}
              </AppText>
            </View>
            <View style={styles.routeLine}>
              <Ionicons name="location" size={13} color={colors.accent} />
              <AppText variant="caption" color={colors.textSecondary} style={styles.routeText}>
                Dropoff: {delivery.dropoffAddress}
              </AppText>
            </View>
          </View>
          <AppText variant="caption" color={colors.muted}>
            Farmer: {delivery.farmer?.farmName || delivery.farmer?.fullName}
            {(delivery.offeredFee ?? 0) > 0 ? ` · Offered fee: ${delivery.offeredFee?.toLocaleString()} ETB` : ''}
          </AppText>
          <FormField
            label="Quote delivery fee in ETB (optional)"
            value={feeInputs[delivery._id] ?? (delivery.offeredFee ? String(delivery.offeredFee) : '')}
            onChangeText={val => setFeeInputs(prev => ({ ...prev, [delivery._id]: val }))}
            keyboardType="numeric"
            placeholder="e.g. 2500"
            icon="cash-outline"
          />
          <View style={styles.cardActions}>
            <PrimaryButton
              label="Maps"
              icon="map-outline"
              variant="outline"
              size="sm"
              onPress={() => void openRoute(delivery)}
            />
            <PrimaryButton
              label="Call farm"
              icon="call-outline"
              variant="outline"
              size="sm"
              onPress={() => void callPhoneNumber(delivery.farmer?.phoneNumber, 'farmer')}
            />
            <PrimaryButton
              label="Accept delivery"
              icon="checkmark-circle-outline"
              size="sm"
              style={styles.flexBtn}
              disabled={user?.accountStatus !== 'verified'}
              onPress={() =>
                void claim(delivery).catch(reason =>
                  setActionError(reason instanceof Error ? reason.message : 'Delivery could not be claimed')
                )
              }
            />
          </View>
        </SurfaceCard>
      ))}

      <PageTitle eyebrow="My Jobs" title={t('assignedToMe')} />
      {mine.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {mine.error ? <Notice tone="error" message={mine.error} /> : null}
      {!mine.loading && !mine.error && !mine.data?.items.length ? (
        <Notice message="You have not claimed any deliveries yet." />
      ) : null}
      {mine.data?.items.map(delivery => (
        <SurfaceCard key={delivery._id} style={styles.card}>
          <View style={styles.mineTop}>
            <AppText variant="title" style={styles.flexBtn}>
              {delivery.order.productName} · {delivery.order.quantity} {delivery.order.unit}
            </AppText>
            <View style={styles.statusChip}>
              <AppText variant="micro" color={colors.primaryDark}>
                {delivery.status.replaceAll('_', ' ').toUpperCase()}
              </AppText>
            </View>
          </View>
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
          {(delivery.offeredFee ?? delivery.order.deliveryFee ?? 0) > 0 ? (
            <AppText variant="label" color={colors.primaryDark}>
              {t('deliveryFeeLabel')}: {(delivery.offeredFee ?? delivery.order.deliveryFee ?? 0).toLocaleString()} ETB
            </AppText>
          ) : null}
          {delivery.status === 'assigned' ? (
            <View style={styles.feeRow}>
              <View style={styles.flexBtn}>
                <FormField
                  label="Update delivery fee (ETB)"
                  value={feeInputs[delivery._id] ?? (delivery.offeredFee ? String(delivery.offeredFee) : '')}
                  onChangeText={val => setFeeInputs(prev => ({ ...prev, [delivery._id]: val }))}
                  keyboardType="numeric"
                  placeholder="e.g. 2500"
                />
              </View>
              <PrimaryButton
                label="Save fee"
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
                label={delivery.requiresHandoverPin ? '4-digit buyer handover PIN (required)' : '4-digit buyer handover PIN (if provided)'}
                value={pinInputs[delivery._id] ?? ''}
                onChangeText={val => setPinInputs(prev => ({ ...prev, [delivery._id]: val }))}
                keyboardType="number-pad"
                maxLength={4}
                placeholder="Ask buyer on drop-off"
                icon="key-outline"
              />
              <FormField
                label="Delivery note (optional)"
                value={noteInputs[delivery._id] ?? ''}
                onChangeText={val => setNoteInputs(prev => ({ ...prev, [delivery._id]: val }))}
                placeholder="Received by storekeeper / gate info"
              />
            </View>
          ) : null}
          {delivery.proofNote ? (
            <AppText variant="caption" color={colors.primaryDark}>
              Handover note: {delivery.proofNote}
            </AppText>
          ) : null}
          {delivery.status === 'cancelled' ? (
            <Notice tone="error" message="This delivery was cancelled by an administrator." />
          ) : null}
          <View style={styles.cardActions}>
            <PrimaryButton
              label="Maps"
              icon="map-outline"
              variant="outline"
              size="sm"
              onPress={() => void openRoute(delivery)}
            />
            <PrimaryButton
              label="Call farm"
              icon="call-outline"
              variant="outline"
              size="sm"
              onPress={() => void callPhoneNumber(delivery.farmer?.phoneNumber, 'farmer')}
            />
            {delivery.order.buyer?.phoneNumber ? (
              <PrimaryButton
                label="Call buyer"
                icon="call-outline"
                variant="outline"
                size="sm"
                onPress={() => void callPhoneNumber(delivery.order.buyer?.phoneNumber, 'buyer')}
              />
            ) : null}
            {delivery.status !== 'delivered' && delivery.status !== 'cancelled' ? (
              <PrimaryButton
                label={delivery.status === 'assigned' ? 'Pick up & start transit' : 'Confirm delivery'}
                icon="arrow-forward-circle-outline"
                size="sm"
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
      ))}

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
  cardActions: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }
});
