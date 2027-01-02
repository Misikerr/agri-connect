import type { ProductSummary } from '@/types/marketplace';

export interface ProductTransportMeta {
  distanceKm: number;
  ratePerKm: number;
  options: number[];
  selectedPercent: number;
  farmerPercent: number;
  totalTransport: number;
  buyerTransport: number;
  farmerTransport: number;
}

/** Compute buyer-visible transport terms and share percentages for a product listing. */
export function getProductTransportMeta(
  product: Pick<ProductSummary, 'estimatedDistanceKm' | 'transportRatePerKm' | 'buyerTransportPercent' | 'transportShareOptions'>,
  requestedPercent?: number
): ProductTransportMeta {
  const distanceKm = Math.max(0, Math.round((product.estimatedDistanceKm ?? 80) * 10) / 10);
  const ratePerKm = Math.max(0, Math.round((product.transportRatePerKm ?? 18) * 100) / 100);
  const rawOptions = product.transportShareOptions?.length
    ? product.transportShareOptions
    : [product.buyerTransportPercent ?? 50, 75];
  const options = [...new Set(rawOptions.map(v => Math.min(100, Math.max(0, Math.round(v)))))].sort((a, b) => a - b);

  const fallback = options.includes(Math.round(product.buyerTransportPercent ?? 50))
    ? Math.round(product.buyerTransportPercent ?? 50)
    : options[0] ?? 50;
  const selectedPercent =
    requestedPercent !== undefined && options.includes(Math.round(requestedPercent))
      ? Math.round(requestedPercent)
      : fallback;
  const farmerPercent = Math.round((100 - selectedPercent) * 10) / 10;

  const totalTransport = Math.round(distanceKm * ratePerKm * 100) / 100;
  const buyerTransport = Math.round(totalTransport * (selectedPercent / 100) * 100) / 100;
  const farmerTransport = Math.round((totalTransport - buyerTransport) * 100) / 100;

  return {
    distanceKm,
    ratePerKm,
    options,
    selectedPercent,
    farmerPercent,
    totalTransport,
    buyerTransport,
    farmerTransport
  };
}
