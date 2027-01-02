import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/AppText';
import { SurfaceCard } from '@/components/SurfaceCard';
import { resolveMediaUrl } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import type { ProductSummary } from '@/types/marketplace';
import { getProductTransportMeta } from '@/utils/transport';
import { colors, radius, spacing } from '@/theme/tokens';

export function ProductCard({ product, onPress }: { product: ProductSummary; onPress: () => void }) {
  const { t, tCategory } = useLanguage();
  const imageUri = resolveMediaUrl(product.imageUrls?.[0]);
  const transport = getProductTransportMeta(product);
  const minGoods = Math.round(product.minimumOrder * product.pricePerUnit * 100) / 100;
  const minTotal = Math.round((minGoods + transport.buyerTransport) * 100) / 100;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${product.pricePerUnit} birr per ${product.unit}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <SurfaceCard style={styles.card}>
        <View style={styles.mediaWrap}>
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              accessibilityLabel={`${product.name} product photo`}
              style={styles.image}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.placeholder}>
              <Ionicons name="leaf-outline" size={34} color={colors.primary} />
              <AppText variant="caption" color={colors.primaryDark}>
                {tCategory(product.category)}
              </AppText>
            </View>
          )}
          <View style={styles.topBadges}>
            <View style={styles.categoryPill}>
              <AppText variant="micro" color={colors.primaryDark}>
                {tCategory(product.category).toUpperCase()}
              </AppText>
            </View>
            {product.grade ? (
              <View style={styles.gradePill}>
                <AppText variant="micro" color={colors.textSecondary}>
                  {product.grade}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <AppText variant="title" style={styles.title} numberOfLines={1}>
              {product.name}
            </AppText>
            <View style={styles.priceBadge}>
              <AppText variant="label" color={colors.primaryDark}>
                {product.pricePerUnit.toLocaleString()} {t('etb')}
              </AppText>
              <AppText variant="micro" color={colors.muted}>
                / {product.unit}
              </AppText>
            </View>
          </View>

          <AppText variant="caption" color={colors.muted} numberOfLines={2}>
            {product.description}
          </AppText>

          <View style={styles.metaRow}>
            <View style={styles.metaChip}>
              <Ionicons name="cube-outline" size={14} color={colors.primary} />
              <AppText variant="caption" color={colors.textSecondary}>
                {t('leftMinOrder', { qty: product.quantityAvailable.toLocaleString(), unit: product.unit, min: product.minimumOrder })}
              </AppText>
            </View>
            <View style={styles.metaChip}>
              <Ionicons name="location-outline" size={14} color={colors.muted} />
              <AppText variant="caption" color={colors.muted}>
                {product.region}
              </AppText>
            </View>
          </View>

          <View style={styles.transportStrip}>
            <View style={styles.metaChip}>
              <Ionicons name="car-outline" size={14} color={colors.info} />
              <AppText variant="caption" color={colors.info}>
                {t('transportSummaryShort', {
                  km: transport.distanceKm,
                  rate: transport.ratePerKm,
                  options: transport.options.join('% / ')
                })}
              </AppText>
            </View>
            <AppText variant="caption" color={colors.primaryDark}>
              {t('buyerPaysLabel')} {transport.selectedPercent}% (+{transport.buyerTransport.toLocaleString()} {t('etb')}) · {t('totalYouPay')}: {minTotal.toLocaleString()}+ {t('etb')}
            </AppText>
          </View>

          <View style={styles.footer}>
            <View style={styles.farmerRow}>
              <Ionicons
                name={product.farmer?.accountStatus === 'verified' ? 'shield-checkmark' : 'person-circle-outline'}
                size={15}
                color={product.farmer?.accountStatus === 'verified' ? colors.primary : colors.muted}
              />
              <AppText variant="caption" color={colors.textSecondary} numberOfLines={1} style={styles.farmerName}>
                {product.farmer?.farmName || product.farmer?.fullName || t('verifiedLocalFarmer')}
              </AppText>
            </View>
            <View style={styles.viewCta}>
              <AppText variant="caption" color={colors.primary} style={styles.viewCtaText}>
                {t('view')}
              </AppText>
              <Ionicons name="chevron-forward" size={14} color={colors.primary} />
            </View>
          </View>
        </View>
      </SurfaceCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.92, transform: [{ scale: 0.995 }] },
  card: { padding: 0, overflow: 'hidden', gap: 0 },
  mediaWrap: { position: 'relative', height: 186, backgroundColor: colors.surface },
  image: { width: '100%', height: '100%' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, backgroundColor: colors.surface },
  topBadges: {
    position: 'absolute',
    top: spacing.sm + 2,
    left: spacing.sm + 2,
    right: spacing.sm + 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs
  },
  categoryPill: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4
  },
  gradePill: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4
  },
  body: { padding: spacing.md + 2, gap: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { flex: 1 },
  priceBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    gap: 2
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  transportStrip: {
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    gap: 2
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm
  },
  farmerRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5 },
  farmerName: { flex: 1, fontWeight: '500' },
  viewCta: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  viewCtaText: { fontWeight: '700' }
});
