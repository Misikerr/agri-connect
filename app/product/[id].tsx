import { useState } from 'react';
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
import { useCart } from '@/state/CartContext';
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
  const [feedback, setFeedback] = useState('');
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [busy, setBusy] = useState(false);

  const product = data?.item;
  const images = (product?.imageUrls ?? []).map(uri => resolveMediaUrl(uri)).filter((uri): uri is string => Boolean(uri));
  const activeImage = images[selectedImageIndex] ?? images[0];
  const numericQty = Number(quantity) || 0;
  const validQuantity = Boolean(product && numericQty >= product.minimumOrder && numericQty <= product.quantityAvailable);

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
      setFeedback(`Enter a quantity between ${product.minimumOrder} and ${product.quantityAvailable} ${product.unit}.`);
      return;
    }
    if (!region.trim()) {
      setFeedback('Enter your delivery region.');
      return;
    }
    if (address.trim().length < 3) {
      setFeedback('Enter your delivery address (at least 3 characters).');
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
          paymentMethod,
          ...(paymentMethod === 'manual_transfer' && paymentReference.trim()
            ? { paymentReference: paymentReference.trim() }
            : {})
        })
      });
      setFeedback('Order request sent to the farmer.');
      setOrderPlaced(true);
      setQuantity('');
      setPaymentReference('');
    } catch (reason) {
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
      headerTitle={product?.name ?? 'Product details'}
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
                  No photo provided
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
              eyebrow={product.category}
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
                {product.pricePerUnit.toLocaleString()} ETB
              </AppText>
              <AppText color={colors.muted}>/ {product.unit}</AppText>
            </View>
            <AppText color={colors.textSecondary}>{product.description}</AppText>
            <View style={styles.specsRow}>
              <View style={styles.specBox}>
                <AppText variant="caption" color={colors.muted}>Available</AppText>
                <AppText variant="label">{product.quantityAvailable.toLocaleString()} {product.unit}</AppText>
              </View>
              <View style={styles.specBox}>
                <AppText variant="caption" color={colors.muted}>Minimum order</AppText>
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
                  {product.farmer?.accountStatus === 'verified' ? 'Verified producer' : 'Producer'} · {product.region}
                </AppText>
              </View>
              <View style={styles.ratingBadge}>
                <Ionicons name="star" size={14} color={colors.accent} />
                <AppText variant="label">
                  {reviews.data?.averageRating ? `${reviews.data.averageRating} (${reviews.data.count})` : 'New'}
                </AppText>
              </View>
            </View>
            {product.farmer?.phoneNumber ? (
              <PrimaryButton
                label={`Call ${product.farmer.farmName || product.farmer.fullName}`}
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
            <AppText variant="title">Order quantity</AppText>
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
                  label={`Quantity (${product.unit})`}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="numeric"
                  placeholder={`Min ${product.minimumOrder}`}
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

            {validQuantity ? (
              <View style={styles.totalRow}>
                <AppText variant="label" color={colors.primaryDark}>Estimated subtotal</AppText>
                <AppText variant="title" color={colors.primaryDark}>
                  {(numericQty * product.pricePerUnit).toLocaleString()} ETB
                </AppText>
              </View>
            ) : null}

            <View style={styles.cartButtons}>
              <PrimaryButton
                label="Add to cart"
                icon="cart-outline"
                disabled={!validQuantity}
                style={styles.flexBtn}
                onPress={() => {
                  cart.addItem(product, Number(quantity));
                  setFeedback(`${quantity} ${product.unit} of ${product.name} added to your cart.`);
                }}
              />
              <PrimaryButton
                label={`Cart (${cart.count})`}
                variant="secondary"
                onPress={() => router.push('/cart')}
              />
            </View>

            {feedback ? (
              <Notice
                message={feedback}
                tone={
                  feedback.startsWith('Order request') || feedback.endsWith('added to your cart.')
                    ? 'success'
                    : 'error'
                }
              />
            ) : null}
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">Direct order request</AppText>
            <AppText variant="caption" color={colors.muted}>
              Send an immediate order request straight to this farmer with your delivery address and payment preference.
            </AppText>
            <FormField label="Delivery region" value={region} onChangeText={setRegion} placeholder="e.g. Addis Ababa, Oromia" />
            <FormField label="Delivery zone (optional)" value={zone} onChangeText={setZone} placeholder="e.g. Bole" />
            <FormField label="Delivery address" value={address} onChangeText={setAddress} placeholder="Street, landmark, or loading bay" multiline />
            <View style={styles.payMethods}>
              <Pressable
                onPress={() => setPaymentMethod('cash_on_delivery')}
                style={[styles.payOption, paymentMethod === 'cash_on_delivery' && styles.payOptionActive]}
              >
                <AppText variant="caption" color={paymentMethod === 'cash_on_delivery' ? colors.white : colors.primaryDark}>
                  Cash on delivery
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => setPaymentMethod('manual_transfer')}
                style={[styles.payOption, paymentMethod === 'manual_transfer' && styles.payOptionActive]}
              >
                <AppText variant="caption" color={paymentMethod === 'manual_transfer' ? colors.white : colors.primaryDark}>
                  Bank / Manual transfer
                </AppText>
              </Pressable>
            </View>
            {paymentMethod === 'manual_transfer' ? (
              <FormField
                label="Transfer reference or receipt URL (optional)"
                value={paymentReference}
                onChangeText={setPaymentReference}
                autoCapitalize="none"
                placeholder="You can also submit this later in My orders"
              />
            ) : null}
            <PrimaryButton
              label={busy ? 'Sending request…' : 'Proceed to checkout'}
              icon="paper-plane-outline"
              loading={busy}
              disabled={busy}
              onPress={() => void placeOrder()}
            />
            {orderPlaced ? (
              <PrimaryButton label="View my orders" variant="secondary" icon="receipt-outline" onPress={() => router.push('/orders')} />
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
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md
  },
  cartButtons: { flexDirection: 'row', gap: spacing.sm },
  flexBtn: { flex: 1 },
  payMethods: { flexDirection: 'row', gap: spacing.sm },
  payOption: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.2,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center'
  },
  payOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary }
});
