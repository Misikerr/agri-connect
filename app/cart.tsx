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
import { useCart } from '@/state/CartContext';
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
  const [region, setRegion] = useState(user?.region ?? '');
  const [zone, setZone] = useState(user?.zone ?? '');
  const [address, setAddress] = useState(user?.address ?? '');
  const [paymentMethod, setPaymentMethod] = useState<'cash_on_delivery' | 'manual_transfer'>('cash_on_delivery');
  const [paymentReference, setPaymentReference] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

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
    setBusy(true);
    try {
      const result = await authenticatedRequest<{ items: Array<{ _id: string }> }>('/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.items.map(item => ({ productId: item.product._id, quantity: item.quantity })),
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
    <AppScreen headerTitle="Cart" showBack onBack={() => router.replace('/buyer')}>
      <PageTitle
        eyebrow="Checkout"
        title="Your cart"
        subtitle="Review quantities and delivery details before sending order requests."
      />
      {error ? <Notice tone="error" message={error} /> : null}
      {success ? (
        <View style={styles.successBox}>
          <Notice tone="success" message={success} />
          <PrimaryButton label="View my orders" icon="receipt-outline" onPress={() => router.replace('/orders')} />
        </View>
      ) : null}
      {!cart.items.length && !success ? (
        <Notice message="Your cart is empty. Add produce from the marketplace to start an order." />
      ) : null}

      {cart.items.map(({ product, quantity }) => {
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
                  {product.pricePerUnit.toLocaleString()} ETB / {product.unit} · {product.farmer?.farmName || product.farmer?.fullName}
                </AppText>
                <AppText variant="label" color={colors.primaryDark}>
                  {(quantity * product.pricePerUnit).toLocaleString()} ETB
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
              <AppText variant="label" color={colors.primaryDark}>Order subtotal</AppText>
              <AppText variant="heading" color={colors.primaryDark}>
                {cart.subtotal.toLocaleString()} ETB
              </AppText>
            </View>
            <AppText variant="caption" color={colors.textSecondary}>
              Delivery charges are agreed separately with the farmer or transporter. Stock is confirmed upon acceptance.
            </AppText>
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">Delivery destination</AppText>
            <FormField label="Delivery region" value={region} onChangeText={setRegion} placeholder="e.g. Addis Ababa, Oromia" icon="location-outline" />
            <FormField label="Delivery zone (optional)" value={zone} onChangeText={setZone} placeholder="e.g. Bole, East Shewa" />
            <FormField label="Delivery address" value={address} onChangeText={setAddress} placeholder="Street, landmark, or loading bay" multiline />
          </SurfaceCard>

          <SurfaceCard>
            <AppText variant="title">Payment method</AppText>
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
                  Cash on delivery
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
            ) : (
              <AppText variant="caption" color={colors.muted}>
                Pay upon delivery. Once the farmer accepts, you can track and confirm your order in My orders.
              </AppText>
            )}
            <PrimaryButton
              label={busy ? 'Sending order requests…' : 'Proceed to checkout'}
              icon="checkmark-circle-outline"
              loading={busy}
              disabled={busy}
              onPress={() => void checkout()}
            />
          </SurfaceCard>
        </>
      ) : null}

      <PrimaryButton label="Back to marketplace" variant="outline" onPress={() => router.replace('/buyer')} />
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
    alignItems: 'center',
    justifyContent: 'space-between',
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
  summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  successBox: { gap: spacing.sm },
  payMethods: { flexDirection: 'row', gap: spacing.sm },
  payOption: {
    flex: 1,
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
  payOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary }
});
