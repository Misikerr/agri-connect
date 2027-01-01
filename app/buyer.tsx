import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProductCard } from '@/components/ProductCard';
import { RoleGuard } from '@/components/RoleGuard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { useResource } from '@/hooks/useResource';
import { useCart } from '@/state/CartContext';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import type { ProductSummary } from '@/types/marketplace';
import { colors, radius, spacing } from '@/theme/tokens';

const categories = ['All', 'Vegetables', 'Fruits', 'Grains', 'Legumes', 'Dairy', 'Coffee & Spices'];

export default function BuyerHome() {
  return (
    <RoleGuard role="buyer">
      <BuyerDashboard />
    </RoleGuard>
  );
}

function BuyerDashboard() {
  const { user, signOut } = useSession();
  const { t, tCategory } = useLanguage();
  const cart = useCart();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [region, setRegion] = useState('');
  const [zone, setZone] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (category !== 'All') params.set('category', category);
  params.set('limit', '50');
  if (region.trim()) params.set('region', region.trim());
  if (zone.trim()) params.set('zone', zone.trim());
  const { data, loading, error, reload } = useResource<{ items: ProductSummary[] }>(`/products?${params.toString()}`);

  const marketParams = new URLSearchParams();
  if (region.trim()) marketParams.set('region', region.trim());
  if (zone.trim()) marketParams.set('zone', zone.trim());
  const market = useResource<{
    summary?: { activeListings: number; totalOrders90d: number; totalVolumeEtb90d: number };
    prices: Array<{ category: string; unit: string; averagePrice: number; lowestPrice: number; highestPrice: number; listingCount: number }>;
    demand: Array<{ category: string; unit: string; orderCount: number; quantity: number; estimatedNext30Days: number }>;
    regionalBreakdown?: Array<{ region: string; listingCount: number; totalStock: number; averagePrice: number }>;
    dailyTrend?: Array<{ date: string; orderCount: number; totalValue: number }>;
    note: string;
  }>(`/market/insights?${marketParams.toString()}`);

  const activeFilterCount = (region.trim() ? 1 : 0) + (zone.trim() ? 1 : 0);

  return (
    <AppScreen
      headerTitle="Agri Connect"
      rightAction={
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => router.push('/cart')}
            accessibilityRole="button"
            accessibilityLabel={`Cart with ${cart.count} items`}
            style={styles.cartPill}
          >
            <Ionicons name="cart-outline" size={17} color={colors.white} />
            <AppText variant="label" color={colors.white}>
              {cart.count}
            </AppText>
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
      <View style={styles.top}>
        <AppText variant="caption" color={colors.muted}>
          {t('welcomeUser', { name: user?.fullName ?? '' })}
        </AppText>
        <PageTitle
          eyebrow={t('marketplaceEyebrow')}
          title={t('freshSupply')}
          subtitle={t('buyerSubtitle')}
        />
      </View>

      {user?.accountStatus !== 'verified' ? (
        <Notice
          tone="warning"
          message={t('pendingBuyerNotice')}
        />
      ) : null}

      <View style={styles.navStrip}>
        <Pressable onPress={() => router.push('/orders')} style={styles.navChip}>
          <Ionicons name="receipt-outline" size={16} color={colors.primary} />
          <AppText variant="label" color={colors.primaryDark}>{t('myOrders')}</AppText>
        </Pressable>
        <Pressable onPress={() => router.push('/messages')} style={styles.navChip}>
          <Ionicons name="chatbubble-outline" size={16} color={colors.primary} />
          <AppText variant="label" color={colors.primaryDark}>{t('messages')}</AppText>
        </Pressable>
        <Pressable onPress={() => router.push('/cart')} style={styles.navChip}>
          <Ionicons name="cart-outline" size={16} color={colors.primary} />
          <AppText variant="label" color={colors.primaryDark}>{t('cart')} ({cart.count})</AppText>
        </Pressable>
        <Pressable onPress={() => router.push('/profile')} style={styles.navChip}>
          <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
          <AppText variant="label" color={colors.primaryDark}>{t('profile')}</AppText>
        </Pressable>
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={19} color={colors.muted} />
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={t('searchProductsPlaceholder')}
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            accessibilityLabel={t('searchProductsPlaceholder')}
            returnKeyType="search"
          />
          {text ? (
            <Pressable onPress={() => setText('')} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          onPress={() => setShowFilters(value => !value)}
          style={[styles.filterBtn, (showFilters || activeFilterCount > 0) && styles.filterBtnActive]}
          accessibilityRole="button"
          accessibilityLabel="Toggle location filters"
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={showFilters || activeFilterCount > 0 ? colors.white : colors.primaryDark}
          />
          {activeFilterCount > 0 ? (
            <AppText variant="micro" color={colors.white}>
              {activeFilterCount}
            </AppText>
          ) : null}
        </Pressable>
      </View>

      {showFilters ? (
        <SurfaceCard style={styles.filterCard}>
          <View style={styles.filterHeader}>
            <AppText variant="label">{t('filterByLocation')}</AppText>
            {activeFilterCount > 0 ? (
              <Pressable
                onPress={() => {
                  setRegion('');
                  setZone('');
                }}
              >
                <AppText variant="caption" color={colors.primary}>
                  {t('clearFilters')}
                </AppText>
              </Pressable>
            ) : user?.region ? (
              <Pressable
                onPress={() => {
                  setRegion(user.region ?? '');
                  setZone(user.zone ?? '');
                }}
              >
                <AppText variant="caption" color={colors.primary}>
                  {t('useMyArea', { region: user.region })}
                </AppText>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.filterFields}>
            <View style={styles.filterHalf}>
              <FormField label={t('region')} value={region} onChangeText={setRegion} placeholder={t('anyRegion')} />
            </View>
            <View style={styles.filterHalf}>
              <FormField label={t('zone')} value={zone} onChangeText={setZone} placeholder={t('anyZone')} />
            </View>
          </View>
        </SurfaceCard>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
        {categories.map(item => {
          const selected = item === category;
          return (
            <Pressable
              key={item}
              onPress={() => setCategory(item)}
              style={[styles.category, selected && styles.categorySelected]}
              accessibilityRole="button"
            >
              <AppText variant="label" color={selected ? colors.white : colors.primaryDark}>
                {tCategory(item)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      <PageTitle
        title={t('marketSnapshot')}
        subtitle={t('marketSnapshotSub')}
      />
      {market.loading ? <ActivityIndicator color={colors.primary} /> : null}
      {market.error ? <Notice message={market.error} /> : null}
      {market.data?.summary ? (
        <View style={styles.analyticsRow}>
          <SurfaceCard style={styles.analyticsKpi}>
            <AppText variant="micro" color={colors.muted}>{t('activeSupply')}</AppText>
            <AppText variant="title" color={colors.primaryDark}>
              {t('listingsCount', { count: market.data.summary.activeListings })}
            </AppText>
          </SurfaceCard>
          <SurfaceCard style={styles.analyticsKpi}>
            <AppText variant="micro" color={colors.muted}>{t('tradeVolume90d')}</AppText>
            <AppText variant="title" color={colors.primaryDark}>
              {market.data.summary.totalVolumeEtb90d.toLocaleString()} {t('etb')}
            </AppText>
          </SurfaceCard>
        </View>
      ) : null}
      {market.data?.prices.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.marketStrip}>
          {market.data.prices.map(row => (
            <SurfaceCard key={`${row.category}-${row.unit}`} style={styles.marketCard}>
              <AppText variant="label" color={colors.primaryDark}>
                {tCategory(row.category)} · {row.unit}
              </AppText>
              <AppText variant="title" color={colors.text}>
                {row.averagePrice.toLocaleString()} {t('etb')}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                {row.lowestPrice.toLocaleString()}–{row.highestPrice.toLocaleString()} · {t('listingsCount', { count: row.listingCount })}
              </AppText>
            </SurfaceCard>
          ))}
        </ScrollView>
      ) : null}
      {market.data?.regionalBreakdown?.length ? (
        <SurfaceCard style={styles.regionalCard}>
          <AppText variant="label" color={colors.primaryDark}>{t('regionalSupply')}</AppText>
          {market.data.regionalBreakdown.slice(0, 4).map(row => {
            const maxListings = Math.max(...market.data!.regionalBreakdown!.map(r => r.listingCount), 1);
            const pct = Math.max(12, Math.round((row.listingCount / maxListings) * 100));
            return (
              <View key={row.region} style={styles.regionBarRow}>
                <View style={styles.regionBarHead}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {row.region} ({t('listingsCount', { count: row.listingCount })} · {row.totalStock.toLocaleString()})
                  </AppText>
                  <AppText variant="caption" color={colors.primary}>
                    {row.averagePrice.toLocaleString()} {t('etb')}
                  </AppText>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${pct}%` }]} />
                </View>
              </View>
            );
          })}
        </SurfaceCard>
      ) : null}
      {market.data?.demand.length ? (
        <AppText variant="caption" color={colors.muted}>
          {t('demand30d')}{' '}
          {market.data.demand
            .slice(0, 3)
            .map(row => `${tCategory(row.category)} ≈${row.estimatedNext30Days} ${row.unit || ''} (${row.orderCount})`)
            .join(' · ')}
        </AppText>
      ) : null}
      {market.data?.note ? <Notice message={market.data.note} /> : null}
      {!market.loading && !market.error && market.data && !market.data.prices.length ? (
        <Notice message={t('notEnoughMarket')} />
      ) : null}

      <PageTitle
        title={t('availableProduce')}
        subtitle={
          data?.items.length
            ? data.items.length === 1
              ? t('listingsFoundOne')
              : t('listingsFoundMany', { count: data.items.length })
            : undefined
        }
        right={
          <Pressable onPress={reload} style={styles.refreshBtn}>
            <Ionicons name="refresh-outline" size={16} color={colors.primary} />
            <AppText variant="caption" color={colors.primary}>
              {t('refresh')}
            </AppText>
          </Pressable>
        }
      />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {!loading && !error && !data?.items.length ? (
        <Notice message={t('noListingsMatch')} />
      ) : null}
      <View style={styles.productList}>
        {data?.items.map(product => (
          <ProductCard key={product._id} product={product} onPress={() => router.push(`/product/${product._id}`)} />
        ))}
      </View>

      <PrimaryButton label={t('signOut')} variant="ghost" icon="log-out-outline" onPress={() => void signOut()} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 4,
    height: 36
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center'
  },
  top: { gap: 2 },
  navStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
  navChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 8
  },
  searchRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  searchBox: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 15, paddingVertical: 10 },
  filterBtn: {
    minWidth: 48,
    height: 48,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1.2,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4
  },
  filterBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterCard: { padding: spacing.md, gap: spacing.sm },
  filterHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  filterFields: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  filterHalf: { flex: 1, minWidth: 140 },
  categories: { gap: spacing.xs + 2, paddingVertical: 2 },
  category: {
    borderRadius: radius.pill,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 8
  },
  categorySelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  marketStrip: { gap: spacing.sm, paddingVertical: 2 },
  marketCard: { minWidth: 210, padding: spacing.md, gap: 4 },
  analyticsRow: { flexDirection: 'row', gap: spacing.sm },
  analyticsKpi: { flex: 1, padding: spacing.md, gap: 2 },
  regionalCard: { padding: spacing.md, gap: spacing.sm },
  regionBarRow: { gap: 4 },
  regionBarHead: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  barTrack: { height: 7, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.primary },
  refreshBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 },
  productList: { gap: spacing.md }
});
