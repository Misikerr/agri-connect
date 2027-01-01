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
import { useSession } from '@/state/SessionContext';
import { colors, radius, spacing } from '@/theme/tokens';

const quickCategories = ['Vegetables', 'Fruits', 'Grains', 'Legumes', 'Dairy', 'Coffee & Spices'];
const quickUnits = ['kg', 'quintal', 'crate', 'liter', 'piece'];

export default function NewProductScreen() {
  return (
    <RoleGuard role="farmer">
      <NewProductForm />
    </RoleGuard>
  );
}

function NewProductForm() {
  const { user } = useSession();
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
    grade: ''
  });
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
          grade: item.grade ?? ''
        });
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
          minimumOrder: Number(values.minimumOrder)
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
    <AppScreen headerTitle={editId ? 'Edit product' : 'New product'} showBack onBack={() => router.replace('/farmer')}>
      <PageTitle
        eyebrow="Farmer Studio"
        title={editId ? 'Update your harvest listing' : 'Publish fresh produce'}
        subtitle="Add clear photos and accurate stock details so buyers can order with confidence."
      />

      {loading ? <ActivityIndicator size="large" color={colors.primary} /> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {success ? <Notice tone="success" message={success} /> : null}

      <ProductImagePicker images={imageUrls} onChange={setImageUrls} />

      <SurfaceCard>
        <AppText variant="title">Product details</AppText>
        <FormField
          label="Product name"
          value={values.name}
          onChangeText={field('name')}
          placeholder="e.g. Fresh Roma Tomatoes"
          icon="leaf-outline"
        />
        <View style={styles.chipSection}>
          <AppText variant="label" color={colors.textSecondary}>Category</AppText>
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
                    {cat}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <FormField
            label="Or enter custom category"
            value={values.category}
            onChangeText={field('category')}
            placeholder="Vegetables, grains, fruit…"
          />
        </View>
        <FormField
          label="Description"
          value={values.description}
          onChangeText={field('description')}
          multiline
          numberOfLines={4}
          placeholder="Describe harvest freshness, variety, packaging, and pickup readiness."
        />
        <FormField
          label="Quality grade (optional)"
          value={values.grade}
          onChangeText={field('grade')}
          placeholder="e.g. Grade A, Organic, Washed"
          icon="ribbon-outline"
        />
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">Pricing & inventory</AppText>
        <View style={styles.row}>
          <View style={styles.half}>
            <FormField
              label="Price per unit (ETB)"
              value={values.pricePerUnit}
              onChangeText={field('pricePerUnit')}
              keyboardType="decimal-pad"
              placeholder="0"
              icon="cash-outline"
            />
          </View>
          <View style={styles.half}>
            <FormField
              label="Available stock"
              value={values.quantityAvailable}
              onChangeText={field('quantityAvailable')}
              keyboardType="numeric"
              placeholder="0"
              icon="cube-outline"
            />
          </View>
        </View>

        <View style={styles.chipSection}>
          <AppText variant="label" color={colors.textSecondary}>Selling unit</AppText>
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
            <FormField label="Unit label" value={values.unit} onChangeText={field('unit')} placeholder="kg, crate…" />
          </View>
          <View style={styles.half}>
            <FormField
              label="Minimum order"
              value={values.minimumOrder}
              onChangeText={field('minimumOrder')}
              keyboardType="numeric"
              placeholder="1"
            />
          </View>
        </View>
      </SurfaceCard>

      <SurfaceCard>
        <AppText variant="title">Farm location</AppText>
        <FormField label="Region" value={values.region} onChangeText={field('region')} icon="location-outline" />
        <View style={styles.row}>
          <View style={styles.half}>
            <FormField label="Zone (optional)" value={values.zone} onChangeText={field('zone')} />
          </View>
          <View style={styles.half}>
            <FormField label="Woreda (optional)" value={values.woreda} onChangeText={field('woreda')} />
          </View>
        </View>
      </SurfaceCard>

      <View style={styles.actions}>
        <PrimaryButton
          label={busy ? 'Saving…' : editId ? 'Save changes for review' : 'Submit listing for review'}
          icon={editId ? 'checkmark-circle-outline' : 'paper-plane-outline'}
          loading={busy}
          disabled={!canSubmit}
          onPress={() => void submit()}
        />
        <PrimaryButton label="Back to dashboard" variant="outline" onPress={() => router.replace('/farmer')} />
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
