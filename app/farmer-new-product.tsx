import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppScreen } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { FormField } from '@/components/FormField';
import { Notice } from '@/components/Notice';
import { PageTitle } from '@/components/PageTitle';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ProductImagePicker } from '@/components/ProductImagePicker';
import { RoleGuard } from '@/components/RoleGuard';
import { SurfaceCard } from '@/components/SurfaceCard';
import { authenticatedRequest, ApiError } from '@/services/api';
import { useLanguage } from '@/state/LanguageContext';
import { useSession } from '@/state/SessionContext';
import { colors, radius, spacing } from '@/theme/tokens';

const quickCategories = ['Vegetables', 'Fruits', 'Grains', 'Legumes', 'Dairy', 'Coffee & Spices'];
const quickUnits = ['kg', 'quintal', 'crate', 'liter', 'piece'];
const transportSharePresets = [25, 50, 75, 100];

export default function NewProductScreen() {
  return (
    <RoleGuard role="farmer">
      <NewProductForm />
    </RoleGuard>
  );
}

function NewProductForm() {
  const { user } = useSession();
  const { t, tCategory } = useLanguage();
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = typeof params.id === 'string' ? params.id : undefined;

  const [values, setValues] = useState({
    name: '',
    category: '',
    description: '',
    pricePerUnit: '',
    quantityAvailable: '',
    unit: 'kg',
    minimumOrder: '1',
    region: user?.region ?? '',
    zone: user?.zone ?? '',
    woreda: user?.woreda ?? '',
    grade: '',
    estimatedDistanceKm: '80',
    transportRatePerKm: '18'
  });
  const [shareOptions, setShareOptions] = useState<number[]>([50, 75]);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(Boolean(editId));

  const field = (key: keyof typeof values) => (value: string) =>
    setValues(previous => ({ ...previous, [key]: value }));

  useEffect(() => {
    if (!editId) return;
    let mounted = true;
    authenticatedRequest<{
      item: {
        name: string;
        category: string;
        description: string;
        pricePerUnit: number;
        quantityAvailable: number;
        unit: string;
        minimumOrder: number;
        region: string;
        zone?: string;
        woreda?: string;
        grade?: string;
        imageUrls?: string[];
        estimatedDistanceKm?: number;
        transportRatePerKm?: number;
        transportShareOptions?: number[];
      };
    }>(`/products/mine/${editId}`)
      .then(({ item }) => {
        if (!mounted) return;
        setValues({
          name: item.name,
          category: item.category,
          description: item.description,
          pricePerUnit: String(item.pricePerUnit),
          quantityAvailable: String(item.quantityAvailable),
          unit: item.unit,
          minimumOrder: String(item.minimumOrder),
          region: item.region,
          zone: item.zone ?? '',
          woreda: item.woreda ?? '',
          grade: item.grade ?? '',
          estimatedDistanceKm: String(item.estimatedDistanceKm ?? 80),
          transportRatePerKm: String(item.transportRatePerKm ?? 18)
        });
        if (item.transportShareOptions?.length) {
          setShareOptions(item.transportShareOptions);
        }
        setImageUrls(item.imageUrls ?? []);
      })
      .catch(reason => {
        if (mounted) setError(reason instanceof Error ? reason.message : 'Listing could not be loaded');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [editId]);

  async function submit() {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await authenticatedRequest(editId ? `/products/${editId}` : '/products', {
        method: editId ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...values,
          zone: values.zone.trim() || undefined,
          woreda: values.woreda.trim() || undefined,
          grade: values.grade.trim() || undefined,
          imageUrls,
          pricePerUnit: Number(values.pricePerUnit),
          quantityAvailable: Number(values.quantityAvailable),
          minimumOrder: Number(values.minimumOrder),
          estimatedDistanceKm: Number(values.estimatedDistanceKm) || 0,
          transportRatePerKm: Number(values.transportRatePerKm) || 0,
          buyerTransportPercent: shareOptions[0] ?? 50,
          transportShareOptions: shareOptions
        })
      });
      setSuccess(
        editId
          ? 'Changes saved and sent for product review.'
          : 'Listing submitted. It will appear in the marketplace after product review.'
      );
      if (!editId) {
        setValues(previous => ({
          ...previous,
          name: '',
          category: '',
          description: '',
          pricePerUnit: '',
          quantityAvailable: '',
          minimumOrder: '1',
          grade: ''
        }));
        setImageUrls([]);
      }
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Product could not be saved');
    } finally {
      setBusy(false);
    }
  }

  function toggleShareOption(pct: number) {
    setShareOptions(prev => {
      if (prev.includes(pct)) {
        return prev.length > 1 ? prev.filter(item => item !== pct) : prev;
      }
      return [...prev, pct].sort((a, b) => a - b);
    });
  }

  const estTransportTotal = Math.round((Number(values.estimatedDistanceKm) || 0) * (Number(values.transportRatePerKm) || 0) * 100) / 100;

  const canSubmit =
    !busy &&
    !loading &&
    Boolean(values.name.trim()) &&
    Boolean(values.category.trim()) &&
    Boolean(values.description.trim()) &&
    Number(values.pricePerUnit) > 0 &&
    values.quantityAvailable !== '' &&
    Number(values.quantityAvailable) >= 0 &&
    Number(values.minimumOrder) >= 1 &&
    Boolean(values.unit.trim()) &&
    Boolean(values.region.trim());

  return (
    <AppScreen headerTitle={editId ? t('editProductTitle') : t('newProductTitle')} showBack onBack={() => router.replace('/farmer')}>
      <PageTitle
        eyebrow={t('farmerStudio')}
        title={editId ? t('updateHarvestListing') : t('publishFreshProduce')}
        subtitle={t('productFormSub')}
      />

      {loading ? <ActivityIndicator size="large" color={colors.primary} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {success ? <Notice tone="success" message={success} /> : null}

      <ProductImagePicker images={imageUrls} onChange={setImageUrls} />

      <SurfaceCard>
        <AppText variant="title">{t('productDetailsTitle')}</AppText>
        <FormField
          label={t('productName')}
          value={values.name}
          onChangeText={field('name')}
          placeholder={t('productName')}
          icon="leaf-outline"
        />
        <View style={styles.chipSection}>
          <AppText variant="label" color={colors.textSecondary}>{t('category')}</AppText>
          <View style={styles.chips}>
            {quickCategories.map(cat => {
              const active = values.category.toLowerCase() === cat.toLowerCase();
              return (
                <Pressable
                  key={cat}
                  onPress={() => field('category')(cat)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <AppText variant="caption" color={active ? colors.white : colors.primaryDark}>
                    {tCategory(cat)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <FormField
            label={t('customCategory')}
            value={values.category}
            onChangeText={field('category')}
            placeholder={t('category')}
          />
        </View>
        <FormField
          label={t('description')}
          value={values.description}
          onChangeText={field('description')}
          multiline
          numberOfLines={4}
          placeholder={t('description')}
        />
        <FormField
          label={t('qualityGradeOptional')}
          value={values.grade}
          onChangeText={field('grade')}
          placeholder="Grade A"
          icon="ribbon-outline"
        />
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">{t('pricingInventory')}</AppText>
        <View style={styles.row}>
          <View style={styles.half}>
            <FormField
              label={t('pricePerUnit')}
              value={values.pricePerUnit}
              onChangeText={field('pricePerUnit')}
              keyboardType="decimal-pad"
              placeholder="0"
              icon="cash-outline"
            />
          </View>
          <View style={styles.half}>
            <FormField
              label={t('availableStock')}
              value={values.quantityAvailable}
              onChangeText={field('quantityAvailable')}
              keyboardType="numeric"
              placeholder="0"
              icon="cube-outline"
            />
          </View>
        </View>

        <View style={styles.chipSection}>
          <AppText variant="label" color={colors.textSecondary}>{t('sellingUnit')}</AppText>
          <View style={styles.chips}>
            {quickUnits.map(u => {
              const active = values.unit.toLowerCase() === u.toLowerCase();
              return (
                <Pressable key={u} onPress={() => field('unit')(u)} style={[styles.chip, active && styles.chipActive]}>
                  <AppText variant="caption" color={active ? colors.white : colors.primaryDark}>
                    {u}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.row}>
          <View style={styles.half}>
            <FormField label={t('unitLabel')} value={values.unit} onChangeText={field('unit')} placeholder="kg, crate…" />
          </View>
          <View style={styles.half}>
            <FormField
              label={t('minimumOrderLabel')}
              value={values.minimumOrder}
              onChangeText={field('minimumOrder')}
              keyboardType="numeric"
              placeholder="1"
            />
          </View>
        </View>
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">{t('transportTermsTitle')}</AppText>
        <View style={styles.row}>
          <View style={styles.half}>
            <FormField
              label={t('defaultDistanceLabel')}
              value={values.estimatedDistanceKm}
              onChangeText={field('estimatedDistanceKm')}
              keyboardType="decimal-pad"
              placeholder="80"
              icon="navigate-outline"
            />
          </View>
          <View style={styles.half}>
            <FormField
              label={t('ratePerKmLabel')}
              value={values.transportRatePerKm}
              onChangeText={field('transportRatePerKm')}
              keyboardType="decimal-pad"
              placeholder="18"
              icon="cash-outline"
            />
          </View>
        </View>
        <View style={styles.chipSection}>
          <AppText variant="label" color={colors.textSecondary}>{t('buyerShareOptionsLabel')}</AppText>
          <View style={styles.chips}>
            {transportSharePresets.map(pct => {
              const active = shareOptions.includes(pct);
              return (
                <Pressable key={pct} onPress={() => toggleShareOption(pct)} style={[styles.chip, active && styles.chipActive]}>
                  <AppText variant="caption" color={active ? colors.white : colors.primaryDark}>
                    {pct}%
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
        <AppText variant="caption" color={colors.primaryDark}>
          {t('totalTransportExtra')}: {estTransportTotal.toLocaleString()} {t('etb')} ·{' '}
          {shareOptions
            .map(pct => `${pct}% = ${Math.round(estTransportTotal * (pct / 100)).toLocaleString()} ${t('etb')}`)
            .join(' · ')}
        </AppText>
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">{t('farmLocation')}</AppText>
        <FormField label={t('region')} value={values.region} onChangeText={field('region')} icon="location-outline" />
        <View style={styles.row}>
          <View style={styles.half}>
            <FormField label={t('deliveryZoneOptional')} value={values.zone} onChangeText={field('zone')} />
          </View>
          <View style={styles.half}>
            <FormField label={t('woredaOptional')} value={values.woreda} onChangeText={field('woreda')} />
          </View>
        </View>
      </SurfaceCard>

      <View style={styles.actions}>
        <PrimaryButton
          label={busy ? t('saving') : editId ? t('saveChangesForReview') : t('submitListingForReview')}
          icon={editId ? 'checkmark-circle-outline' : 'paper-plane-outline'}
          loading={busy}
          disabled={!canSubmit}
          onPress={() => void submit()}
        />
        <PrimaryButton label={t('backToDashboard')} variant="outline" onPress={() => router.replace('/farmer')} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  chipSection: { gap: spacing.xs + 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: 6
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  half: { flex: 1, minWidth: 140 },
  actions: { gap: spacing.sm, marginTop: spacing.xs }
});
