import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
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
import { callPhoneNumber } from '@/utils/phone';
import { calculateProductTransport, computeOrderWeightKg, estimateCorridorDistanceKm, getMinAllowedDistanceKm } from '@/utils/transport';
import { useCart } from '@/state/CartContext';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import type { ProductSummary } from '@/types/marketplace';
import { colors, radius, spacing } from '@/theme/tokens';

export default function ProductDetailPage() {
  return (
    <RoleGuard role="buyer">
      <ProductDetail />
    </RoleGuard>
  );
}

function ProductDetail() {
  const cart = useCart();
  const { user } = useSession();
  const { t, tCategory } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error } = useResource<{ item: ProductSummary }>(`/products/${id}`, Boolean(id));
  const reviews = useResource<{
    items: Array<{ _id: string; rating: number; comment?: string; buyer?: { fullName?: string }; createdAt: string }>;
    count: number;
    averageRating: number | null;
  }>(`/reviews/farmers/${data?.item.farmer?._id ?? ''}`, Boolean(data?.item.farmer?._id));

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [quantity, setQuantity] = useState('');
  const [address, setAddress] = useState(user?.address ?? '');
  const [region, setRegion] = useState(user?.region ?? '');
  const [zone, setZone] = useState(user?.zone ?? '');
  const [paymentMethod, setPaymentMethod] = useState<'cash_on_delivery' | 'manual_transfer'>('cash_on_delivery');
  const [paymentReference, setPaymentReference] = useState('');
  const [distanceKm, setDistanceKm] = useState('');
  const [distanceTouched, setDistanceTouched] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error'>('error');
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [busy, setBusy] = useState(false);

  const product = data?.item;
  const images = (product?.imageUrls ?? []).map(uri => resolveMediaUrl(uri)).filter((uri): uri is string => Boolean(uri));
  const activeImage = images[selectedImageIndex] ?? images[0];
  const numericQty = Number(quantity) || 0;
  const validQuantity = Boolean(product && numericQty >= product.minimumOrder && numericQty <= product.quantityAvailable);

  const estimatedCorridorKm = product
    ? estimateCorridorDistanceKm(
        { region: product.region, zone: product.zone, woreda: product.woreda },
        { region, zone, address }
      )
    : 65;
  const minAllowedKm = getMinAllowedDistanceKm(estimatedCorridorKm);

  useEffect(() => {
    if (!product || distanceTouched) return;
    setDistanceKm(String(estimatedCorridorKm));
  }, [product?._id, estimatedCorridorKm, distanceTouched]);

  useEffect(() => {
    if (!product) return;
    setQuantity(prev => (prev ? prev : String(product.minimumOrder)));
  }, [product?._id, product?.minimumOrder]);

  const parsedDistanceKm = Number(distanceKm) || 0;
  const distanceValid = parsedDistanceKm >= minAllowedKm;
  const effectiveQty = validQuantity ? numericQty : product?.minimumOrder ?? 0;
  const orderWeightKg = product ? computeOrderWeightKg(effectiveQty, product.unit) : 100;
  const transportMeta = product ? calculateProductTransport(product, parsedDistanceKm, orderWeightKg) : null;
  const goodsSubtotal = product ? Math.round(effectiveQty * product.pricePerUnit * 100) / 100 : 0;
  const buyerTotalPayable = transportMeta ? Math.round((goodsSubtotal + transportMeta.buyerTransport) * 100) / 100 : goodsSubtotal;

  function adjustQty(delta: number) {
    if (!product) return;
    const base = numericQty || product.minimumOrder;
    const next = Math.min(product.quantityAvailable, Math.max(product.minimumOrder, base + delta));
    setQuantity(String(next));
  }

  async function placeOrder() {
    if (!product) return;
    setFeedback('');
    setOrderPlaced(false);
    if (!validQuantity) {
      setFeedbackTone('error');
      setFeedback(`Enter a quantity between ${product.minimumOrder} and ${product.quantityAvailable} ${product.unit}.`);
      return;
    }
    if (!region.trim()) {
      setFeedbackTone('error');
      setFeedback('Enter your delivery region.');
      return;
    }
    if (address.trim().length < 3) {
      setFeedbackTone('error');
      setFeedback('Enter your delivery address (at least 3 characters).');
      return;
    }
    if (!distanceValid) {
      setFeedbackTone('error');
      setFeedback(t('distanceTooLowError', { km: parsedDistanceKm, min: minAllowedKm }));
      return;
    }
    setBusy(true);
    try {
      await authenticatedRequest('/orders', {
        method: 'POST',
        body: JSON.stringify({
          productId: product._id,
          quantity: Number(quantity),
          deliveryRegion: region.trim(),
          deliveryZone: zone.trim() || undefined,
          deliveryAddress: address.trim(),
          distanceKm: parsedDistanceKm,
          paymentMethod,
          ...(paymentMethod === 'manual_transfer' && paymentReference.trim()
            ? { paymentReference: paymentReference.trim() }
            : {})
        })
      });
      setFeedbackTone('success');
      setFeedback('Order request sent to the farmer.');
      setOrderPlaced(true);
      setQuantity('');
      setPaymentReference('');
    } catch (reason) {
      setFeedbackTone('error');
      setFeedback(reason instanceof Error ? reason.message : 'Order could not be placed');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <AppScreen
      headerTitle={product?.name ?? t('productDetails')}
      showBack
      rightAction={
        <Pressable onPress={() => router.push('/cart')} style={styles.cartChip} accessibilityLabel="View cart">
          <Ionicons name="cart-outline" size={17} color={colors.primaryDark} />
          <AppText variant="label" color={colors.primaryDark}>
            {cart.count}
          </AppText>
        </Pressable>
      }
    >
      {error ? <Notice tone="error" message={error} /> : null}
      {product ? (
        <>
          <SurfaceCard style={styles.mediaCard}>
            {activeImage ? (
              <Image
                source={{ uri: activeImage }}
                accessibilityLabel={`${product.name} product photo`}
                resizeMode="cover"
                style={styles.heroImage}
              />
            ) : (
              <View style={styles.heroPlaceholder}>
                <Ionicons name="leaf-outline" size={48} color={colors.primary} />
                <AppText variant="label" color={colors.primaryDark}>
                  {t('noPhotoProvided')}
                </AppText>
              </View>
            )}
            {images.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbStrip}>
                {images.map((uri, idx) => (
                  <Pressable
                    key={`${uri}-${idx}`}
                    onPress={() => setSelectedImageIndex(idx)}
                    style={[styles.thumbWrap, idx === selectedImageIndex && styles.thumbWrapActive]}
                  >
                    <Image source={{ uri }} style={styles.thumbImg} resizeMode="cover" />
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </SurfaceCard>

          <SurfaceCard>
            <PageTitle
              eyebrow={tCategory(product.category)}
              title={product.name}
              subtitle={`${product.region}`}
              right={
                product.grade ? (
                  <View style={styles.gradePill}>
                    <AppText variant="micro" color={colors.primaryDark}>
                      {product.grade}
                    </AppText>
                  </View>
                ) : undefined
              }
            />
            <View style={styles.priceRow}>
              <AppText variant="display" color={colors.primary}>
                {product.pricePerUnit.toLocaleString()} {t('etb')}
              </AppText>
              <AppText color={colors.muted}>/ {product.unit}</AppText>
            </View>
            <AppText color={colors.textSecondary}>{product.description}</AppText>
            <View style={styles.specsRow}>
              <View style={styles.specBox}>
                <AppText variant="caption" color={colors.muted}>{t('availableLabel')}</AppText>
                <AppText variant="label">{product.quantityAvailable.toLocaleString()} {product.unit}</AppText>
              </View>
              <View style={styles.specBox}>
                <AppText variant="caption" color={colors.muted}>{t('minOrderLabel')}</AppText>
                <AppText variant="label">{product.minimumOrder} {product.unit}</AppText>
              </View>
            </View>
          </SurfaceCard>

          <SurfaceCard>
            <View style={styles.farmerHeader}>
              <View style={styles.farmerAvatar}>
                <Ionicons name="person" size={20} color={colors.primary} />
              </View>
              <View style={styles.farmerMeta}>
                <AppText variant="title">{product.farmer?.farmName || product.farmer?.fullName}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  {product.farmer?.accountStatus === 'verified' ? t('verifiedProducer') : t('producer')} · {product.region}
                </AppText>
              </View>
              <View style={styles.ratingBadge}>
                <Ionicons name="star" size={14} color={colors.accent} />
                <AppText variant="label">
                  {reviews.data?.averageRating ? `${reviews.data.averageRating} (${reviews.data.count})` : '—'}
                </AppText>
              </View>
            </View>
            {product.farmer?.phoneNumber ? (
              <PrimaryButton
                label={t('callTarget', { name: product.farmer.farmName || product.farmer.fullName })}
                icon="call-outline"
                variant="outline"
                size="sm"
                onPress={() => void callPhoneNumber(product.farmer.phoneNumber, 'producer')}
              />
            ) : null}
            {reviews.error ? <Notice message={reviews.error} /> : null}
            {reviews.data?.items
              .slice(0, 3)
              .filter(review => review.comment)
              .map(review => (
                <View key={review._id} style={styles.reviewRow}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {review.rating}★ · “{review.comment}” — {review.buyer?.fullName || 'Buyer'}
                  </AppText>
                </View>
              ))}
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">{t('orderQuantity')}</AppText>
            <View style={styles.stepperRow}>
              <Pressable
                onPress={() => adjustQty(-1)}
                style={styles.stepperBtn}
                accessibilityRole="button"
                accessibilityLabel="Decrease quantity"
              >
                <Ionicons name="remove" size={20} color={colors.primaryDark} />
              </Pressable>
              <View style={styles.qtyFieldWrap}>
                <FormField
                  label={t('quantityUnit', { unit: product.unit })}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="numeric"
                  placeholder={`${product.minimumOrder}`}
                />
              </View>
              <Pressable
                onPress={() => adjustQty(1)}
                style={styles.stepperBtn}
                accessibilityRole="button"
                accessibilityLabel="Increase quantity"
              >
                <Ionicons name="add" size={20} color={colors.primaryDark} />
              </Pressable>
            </View>

            {transportMeta ? (
              <View style={styles.transportCard}>
                <View style={styles.transportHead}>
                  <AppText variant="label" color={colors.primaryDark}>
                    {t('transportTermsTitle')}
                  </AppText>
                  <AppText variant="caption" color={colors.info}>
                    {t('listingTransportBadge', {
                      rate: transportMeta.ratePerKm,
                      buyerPct: transportMeta.buyerPercent,
                      farmerPct: transportMeta.farmerPercent
                    })}
                  </AppText>
                </View>
                <FormField
                  label={t('distanceFromFarmLabel')}
                  value={distanceKm}
                  onChangeText={val => {
                    setDistanceTouched(true);
                    setDistanceKm(val);
                  }}
                  keyboardType="decimal-pad"
                  placeholder={String(estimatedCorridorKm)}
                  icon="navigate-outline"
                />
                <View style={styles.corridorRow}>
                  <AppText variant="caption" color={distanceValid ? colors.muted : colors.danger} style={styles.flexBtn}>
                    {t('estimatedCorridorHint', { est: estimatedCorridorKm, min: minAllowedKm })}
                  </AppText>
                  {distanceTouched && parsedDistanceKm !== estimatedCorridorKm ? (
                    <Pressable
                      onPress={() => {
                        setDistanceTouched(false);
                        setDistanceKm(String(estimatedCorridorKm));
                      }}
                    >
                      <AppText variant="caption" color={colors.primary}>
                        ~{estimatedCorridorKm} km
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
                <View style={styles.breakdownRow}>
                  <AppText variant="caption" color={colors.textSecondary} style={styles.rowLabel}>{t('goodsLabel')}</AppText>
                  <AppText variant="label" color={colors.text}>{goodsSubtotal.toLocaleString()} {t('etb')}</AppText>
                </View>
                <View style={styles.breakdownBlock}>
                  <View style={styles.breakdownRow}>
                    <AppText variant="caption" color={colors.muted} style={styles.rowLabel}>
                      {t('totalTransportExtra')}
                    </AppText>
                    <AppText variant="label" color={colors.muted}>
                      {transportMeta.totalTransport.toLocaleString()} {t('etb')}
                    </AppText>
                  </View>
                  <AppText variant="caption" color={colors.muted}>
                    {orderWeightKg} kg · {parsedDistanceKm} km × {transportMeta.ratePerKm} {t('etb')}/100kg·km
                  </AppText>
                </View>
                <View style={styles.breakdownRow}>
                  <AppText variant="caption" color={colors.info} style={styles.rowLabel}>
                    {t('transportShareLabel', { percent: transportMeta.buyerPercent })}
                  </AppText>
                  <AppText variant="label" color={colors.info}>
                    +{transportMeta.buyerTransport.toLocaleString()} {t('etb')}
                  </AppText>
                </View>
                <View style={styles.totalRow}>
                  <AppText variant="label" color={colors.primaryDark} style={styles.rowLabel}>{t('totalYouPay')}</AppText>
                  <AppText variant="title" color={colors.primaryDark}>
                    {buyerTotalPayable.toLocaleString()} {t('etb')}
                  </AppText>
                </View>
                <Pressable onPress={() => router.replace('/buyer')} style={styles.altLink}>
                  <Ionicons name="swap-horizontal-outline" size={15} color={colors.primary} />
                  <AppText variant="caption" color={colors.primary} style={styles.rowLabel}>
                    {t('compareOtherListings')}
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.cartButtons}>
              <PrimaryButton
                label={t('addToCart')}
                icon="cart-outline"
                disabled={!validQuantity}
                style={styles.flexBtn}
                onPress={() => {
                  cart.addItem(product, Number(quantity), parsedDistanceKm || estimatedCorridorKm);
                  setFeedbackTone('success');
                  setFeedback(t('addedToCartMsg', { qty: quantity, unit: product.unit, name: product.name }));
                }}
              />
              <PrimaryButton
                label={`${t('cart')} (${cart.count})`}
                variant="secondary"
                onPress={() => router.push('/cart')}
              />
            </View>

            {feedback ? (
              <Notice
                message={feedback}
                tone={feedbackTone}
              />
            ) : null}
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">{t('directOrderRequest')}</AppText>
            <AppText variant="caption" color={colors.muted}>
              {t('directOrderSub')}
            </AppText>
            <FormField label={t('deliveryRegion')} value={region} onChangeText={setRegion} placeholder={t('anyRegion')} />
            <FormField label={t('deliveryZoneOptional')} value={zone} onChangeText={setZone} placeholder={t('anyZone')} />
            <FormField label={t('deliveryAddress')} value={address} onChangeText={setAddress} placeholder={t('addressPlaceholder')} multiline />
            <View style={styles.payMethods}>
              <Pressable
                onPress={() => setPaymentMethod('cash_on_delivery')}
                style={[styles.payOption, paymentMethod === 'cash_on_delivery' && styles.payOptionActive]}
              >
                <AppText variant="caption" color={paymentMethod === 'cash_on_delivery' ? colors.white : colors.primaryDark}>
                  {t('cashOnDelivery')}
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => setPaymentMethod('manual_transfer')}
                style={[styles.payOption, paymentMethod === 'manual_transfer' && styles.payOptionActive]}
              >
                <AppText variant="caption" color={paymentMethod === 'manual_transfer' ? colors.white : colors.primaryDark}>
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
            ) : null}
            <PrimaryButton
              label={busy ? t('sendingRequest') : t('proceedToCheckout')}
              icon="paper-plane-outline"
              loading={busy}
              disabled={busy}
              onPress={() => void placeOrder()}
            />
            {orderPlaced ? (
              <PrimaryButton label={t('viewMyOrders')} variant="secondary" icon="receipt-outline" onPress={() => router.push('/orders')} />
            ) : null}
          </SurfaceCard>
        </>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  cartChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    height: 36
  },
  mediaCard: { padding: spacing.sm, gap: spacing.sm },
  heroImage: { width: '100%', height: 270, borderRadius: radius.md, backgroundColor: colors.surface },
  heroPlaceholder: {
    width: '100%',
    height: 220,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs
  },
  thumbStrip: { gap: spacing.sm },
  thumbWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent'
  },
  thumbWrapActive: { borderColor: colors.primary },
  thumbImg: { width: '100%', height: '100%' },
  gradePill: { backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  specsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  specBox: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2
  },
  farmerHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  farmerAvatar: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center'
  },
  farmerMeta: { flex: 1, gap: 2 },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  reviewRow: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2
  },
  stepperRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  stepperBtn: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceStrong,
    alignItems: 'center',
    justifyContent: 'center'
  },
  qtyFieldWrap: { flex: 1 },
  totalRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md
  },
  cartButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flexBtn: { flex: 1, minWidth: 130 },
  payMethods: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  payOption: {
    flex: 1,
    minWidth: 130,
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center'
  },
  payOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  transportCard: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs + 2
  },
  transportHead: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  shareChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  shareChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 6
  },
  shareChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  corridorRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  breakdownBlock: { gap: 2 },
  breakdownRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: spacing.sm },
  rowLabel: { flex: 1, flexShrink: 1 },
  altLink: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 2 }
});
