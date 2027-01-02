import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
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
import { authenticatedRequest, resolveMediaUrl } from '@/services/api';
import { calculateProductTransport, computeOrderWeightKg, estimateCorridorDistanceKm, getMinAllowedDistanceKm } from '@/utils/transport';
import { useCart } from '@/state/CartContext';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { colors, radius, spacing } from '@/theme/tokens';

export default function CartScreen() {
  return (
    <RoleGuard role="buyer">
      <CartContents />
    </RoleGuard>
  );
}

function CartContents() {
  const cart = useCart();
  const { user } = useSession();
  const { t } = useLanguage();
  const [region, setRegion] = useState(user?.region ?? '');
  const [zone, setZone] = useState(user?.zone ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [paymentMethod, setPaymentMethod] = useState<'cash_on_delivery' | 'manual_transfer'>('cash_on_delivery');
  const [paymentReference, setPaymentReference] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  const itemCalcs = cart.items.map(item => {
    const estimatedKm = estimateCorridorDistanceKm(
      { region: item.product.region, zone: item.product.zone, woreda: item.product.woreda },
      { region, zone, address }
    );
    const minKm = getMinAllowedDistanceKm(estimatedKm);
    const chosenKm = item.distanceKm ?? estimatedKm;
    const weightKg = computeOrderWeightKg(item.quantity, item.product.unit);
    const meta = calculateProductTransport(item.product, chosenKm, weightKg);
    const goodsCost = Math.round(item.quantity * item.product.pricePerUnit * 100) / 100;
    const itemTotal = Math.round((goodsCost + meta.buyerTransport) * 100) / 100;
    return { item, estimatedKm, minKm, chosenKm, weightKg, meta, goodsCost, itemTotal, distanceValid: chosenKm >= minKm };
  });
  const cartTransportTotal = Math.round(itemCalcs.reduce((sum, entry) => sum + entry.meta.buyerTransport, 0) * 100) / 100;
  const cartTotalPayable = Math.round((cart.subtotal + cartTransportTotal) * 100) / 100;

  async function checkout() {
    setError('');
    setSuccess('');
    if (!region.trim()) {
      setError('Enter your delivery region before proceeding to checkout.');
      return;
    }
    if (address.trim().length < 3) {
      setError('Enter your delivery address (at least 3 characters) before proceeding to checkout.');
      return;
    }
    const invalidEntry = itemCalcs.find(entry => !entry.distanceValid);
    if (invalidEntry) {
      setError(t('distanceTooLowError', { km: invalidEntry.chosenKm, min: invalidEntry.minKm }));
      return;
    }
    setBusy(true);
    try {
      const result = await authenticatedRequest<{ items: Array<{ _id: string }> }>('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: itemCalcs.map(entry => ({
            productId: entry.item.product._id,
            quantity: entry.item.quantity,
            distanceKm: entry.chosenKm
          })),
          deliveryRegion: region.trim(),
          deliveryZone: zone.trim() || undefined,
          deliveryAddress: address.trim(),
          paymentMethod,
          ...(paymentMethod === 'manual_transfer' && paymentReference.trim()
            ? { paymentReference: paymentReference.trim() }
            : {})
        })
      });
      cart.clear();
      setPaymentReference('');
      setSuccess(`${result.items.length} order request${result.items.length === 1 ? '' : 's'} sent to the farmer.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Checkout could not be completed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppScreen headerTitle={t('cart')} showBack onBack={() => router.replace('/buyer')}>
      <PageTitle
        eyebrow={t('checkoutEyebrow')}
        title={t('yourCart')}
        subtitle={t('cartSubtitle')}
      />
      {error ? <Notice tone="error" message={error} /> : null}
      {success ? (
        <View style={styles.successBox}>
          <Notice tone="success" message={success} />
          <PrimaryButton label={t('viewMyOrders')} icon="receipt-outline" onPress={() => router.replace('/orders')} />
        </View>
      ) : null}
      {!cart.items.length && !success ? (
        <Notice message={t('cartEmpty')} />
      ) : null}

      {itemCalcs.map(({ item: { product, quantity }, estimatedKm, minKm, chosenKm, meta, goodsCost, itemTotal, distanceValid }) => {
        const thumbUri = resolveMediaUrl(product.imageUrls?.[0]);
        return (
          <SurfaceCard key={product._id} style={styles.itemCard}>
            <View style={styles.itemTop}>
              {thumbUri ? (
                <Image source={{ uri: thumbUri }} style={styles.thumb} resizeMode="cover" />
              ) : (
                <View style={[styles.thumb, styles.thumbPlaceholder]}>
                  <Ionicons name="leaf-outline" size={22} color={colors.primary} />
                </View>
              )}
              <View style={styles.itemInfo}>
                <AppText variant="title">{product.name}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  {product.pricePerUnit.toLocaleString()} {t('etb')} / {product.unit} · {product.farmer?.farmName || product.farmer?.fullName}
                </AppText>
                <AppText variant="caption" color={colors.info}>
                  {meta.weightKg} kg · {chosenKm} km · {t('listingTransportBadge', { rate: meta.ratePerKm, buyerPct: meta.buyerPercent, farmerPct: meta.farmerPercent })}
                </AppText>
                <AppText variant="label" color={colors.primaryDark}>
                  {t('goodsLabel')}: {goodsCost.toLocaleString()} {t('etb')} + {t('transportShareLabel', { percent: meta.buyerPercent })}: {meta.buyerTransport.toLocaleString()} {t('etb')} = {itemTotal.toLocaleString()} {t('etb')}
                </AppText>
              </View>
              <Pressable
                onPress={() => cart.removeItem(product._id)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${product.name}`}
                style={styles.removeBtn}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </View>

            <View style={styles.shareBox}>
              <FormField
                label={t('distanceFromFarmLabel')}
                value={String(chosenKm)}
                onChangeText={val => cart.setDistanceKm(product._id, Number(val) || 0)}
                keyboardType="decimal-pad"
                placeholder={String(estimatedKm)}
                icon="navigate-outline"
              />
              <AppText variant="caption" color={distanceValid ? colors.muted : colors.danger}>
                {t('estimatedCorridorHint', { est: estimatedKm, min: minKm })}
              </AppText>
            </View>

            <View style={styles.stepperBar}>
              <View style={styles.stepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Decrease ${product.name} quantity`}
                  disabled={quantity <= product.minimumOrder}
                  onPress={() => cart.setQuantity(product._id, quantity - 1)}
                  style={[styles.stepBtn, quantity <= product.minimumOrder && styles.stepBtnDisabled]}
                >
                  <Ionicons name="remove" size={17} color={colors.primaryDark} />
                </Pressable>
                <AppText variant="label" style={styles.stepQty}>
                  {quantity} {product.unit}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Increase ${product.name} quantity`}
                  disabled={quantity >= product.quantityAvailable}
                  onPress={() => cart.setQuantity(product._id, quantity + 1)}
                  style={[styles.stepBtn, quantity >= product.quantityAvailable && styles.stepBtnDisabled]}
                >
                  <Ionicons name="add" size={17} color={colors.primaryDark} />
                </Pressable>
              </View>
              <AppText variant="caption" color={colors.muted}>
                Min {product.minimumOrder} · Max {product.quantityAvailable}
              </AppText>
            </View>
          </SurfaceCard>
        );
      })}

      {cart.items.length ? (
        <>
          <SurfaceCard variant="tinted">
            <View style={styles.summaryRow}>
              <AppText variant="caption" color={colors.textSecondary}>{t('goodsLabel')}</AppText>
              <AppText variant="label" color={colors.primaryDark}>
                {cart.subtotal.toLocaleString()} {t('etb')}
              </AppText>
            </View>
            <View style={styles.summaryRow}>
              <AppText variant="caption" color={colors.info}>{t('buyerPaysLabel')}</AppText>
              <AppText variant="label" color={colors.info}>
                +{cartTransportTotal.toLocaleString()} {t('etb')}
              </AppText>
            </View>
            <View style={styles.summaryRow}>
              <AppText variant="label" color={colors.primaryDark}>{t('totalYouPay')}</AppText>
              <AppText variant="heading" color={colors.primaryDark}>
                {cartTotalPayable.toLocaleString()} {t('etb')}
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('subtotalNote')}
            </AppText>
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">{t('deliveryDestination')}</AppText>
            <FormField label={t('deliveryRegion')} value={region} onChangeText={setRegion} placeholder={t('anyRegion')} icon="location-outline" />
            <FormField label={t('deliveryZoneOptional')} value={zone} onChangeText={setZone} placeholder={t('anyZone')} />
            <FormField label={t('deliveryAddress')} value={address} onChangeText={setAddress} placeholder={t('addressPlaceholder')} multiline />
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">{t('paymentMethod')}</AppText>
            <View style={styles.payMethods}>
              <Pressable
                onPress={() => setPaymentMethod('cash_on_delivery')}
                style={[styles.payOption, paymentMethod === 'cash_on_delivery' && styles.payOptionActive]}
              >
                <Ionicons
                  name="cash-outline"
                  size={18}
                  color={paymentMethod === 'cash_on_delivery' ? colors.white : colors.primaryDark}
                />
                <AppText variant="label" color={paymentMethod === 'cash_on_delivery' ? colors.white : colors.primaryDark}>
                  {t('cashOnDelivery')}
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => setPaymentMethod('manual_transfer')}
                style={[styles.payOption, paymentMethod === 'manual_transfer' && styles.payOptionActive]}
              >
                <Ionicons
                  name="card-outline"
                  size={18}
                  color={paymentMethod === 'manual_transfer' ? colors.white : colors.primaryDark}
                />
                <AppText variant="label" color={paymentMethod === 'manual_transfer' ? colors.white : colors.primaryDark}>
                  {t('bankManualTransfer')}
                </AppText>
              </Pressable>
            </View>
            {paymentMethod === 'manual_transfer' ? (
              <FormField
                label={t('transferRefOptional')}
                value={paymentReference}
                onChangeText={setPaymentReference}
                autoCapitalize="none"
                placeholder={t('transferRefHint')}
              />
            ) : (
              <AppText variant="caption" color={colors.muted}>
                {t('codHint')}
              </AppText>
            )}
            <PrimaryButton
              label={busy ? t('sendingOrderRequests') : t('proceedToCheckout')}
              icon="checkmark-circle-outline"
              loading={busy}
              disabled={busy}
              onPress={() => void checkout()}
            />
          </SurfaceCard>
        </>
      ) : null}

      <PrimaryButton label={t('backToMarketplace')} variant="outline" onPress={() => router.replace('/buyer')} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  itemCard: { padding: spacing.md, gap: spacing.sm },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.surface },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  itemInfo: { flex: 1, gap: 2 },
  removeBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepperBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepBtnDisabled: { opacity: 0.4 },
  stepQty: { minWidth: 68, textAlign: 'center' },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  successBox: { gap: spacing.sm },
  payMethods: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  payOption: {
    flex: 1,
    minWidth: 135,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted
  },
  payOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  shareBox: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    padding: spacing.sm,
    gap: 6
  },
  shareChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  shareChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4
  },
  shareChipActive: { backgroundColor: colors.primary, borderColor: colors.primary }
});
