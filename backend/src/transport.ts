export interface TransportSplitInput {
  weightKg?: number;
  distanceKm?: number;
  ratePerKm?: number;
  buyerTransportPercent?: number;
  overrideTotalFee?: number;
}

export interface TransportSplitResult {
  weightKg: number;
  distanceKm: number;
  ratePerKm: number;
  totalFee: number;
  buyerPercent: number;
  farmerPercent: number;
  buyerFee: number;
  farmerFee: number;
}

const UNIT_WEIGHT_KG: Record<string, number> = {
  kg: 1,
  quintal: 100,
  crate: 25,
  liter: 1,
  litre: 1,
  piece: 1
};

export function getUnitWeightKg(unit?: string): number {
  if (!unit) return 1;
  return UNIT_WEIGHT_KG[unit.trim().toLowerCase()] ?? 1;
}

export function computeOrderWeightKg(quantity: number, unit?: string): number {
  return Math.max(1, Math.round(Math.max(0, quantity) * getUnitWeightKg(unit) * 10) / 10);
}

interface HubPoint {
  keywords: string[];
  lat: number;
  lng: number;
}

const ETHIOPIAN_HUBS: HubPoint[] = [
  { keywords: ['ziway', 'batu'], lat: 7.934, lng: 38.716 },
  { keywords: ['bishoftu', 'debre zeit', 'adaa', "ada'a"], lat: 8.752, lng: 38.978 },
  { keywords: ['adama', 'nazret', 'east shewa'], lat: 8.54, lng: 39.27 },
  { keywords: ['yirgacheffe', 'gedeo'], lat: 6.162, lng: 38.206 },
  { keywords: ['hawassa', 'sidama'], lat: 7.062, lng: 38.476 },
  { keywords: ['addis ababa', 'bole', 'akaki', 'kality', 'merkato', 'piassa'], lat: 9.019, lng: 38.752 },
  { keywords: ['shashemene', 'west arsi'], lat: 7.2, lng: 38.6 },
  { keywords: ['arba minch', 'arbaminch', 'gamo'], lat: 6.033, lng: 37.55 },
  { keywords: ['jimma'], lat: 7.673, lng: 36.834 },
  { keywords: ['bahir dar', 'amhara'], lat: 11.574, lng: 37.361 },
  { keywords: ['gondar'], lat: 12.6, lng: 37.466 },
  { keywords: ['mekelle', 'tigray'], lat: 13.497, lng: 39.475 },
  { keywords: ['dire dawa'], lat: 9.6, lng: 41.866 },
  { keywords: ['harar'], lat: 9.313, lng: 42.118 },
  { keywords: ['oromia'], lat: 8.54, lng: 39.27 }
];

function findHubPoint(...parts: Array<string | undefined>): HubPoint | undefined {
  const combined = parts.filter(Boolean).join(' ').toLowerCase();
  if (!combined) return undefined;
  return ETHIOPIAN_HUBS.find(hub => hub.keywords.some(keyword => combined.includes(keyword)));
}

function haversineKm(a: HubPoint, b: HubPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Estimate road distance (km) between origin and destination hubs, with sensible regional fallbacks. */
export function estimateCorridorDistanceKm(
  origin: { region?: string; zone?: string; woreda?: string },
  destination: { region?: string; zone?: string; address?: string }
): number {
  const fromHub = findHubPoint(origin.woreda, origin.zone, origin.region);
  const toHub = findHubPoint(destination.zone, destination.address, destination.region);

  if (fromHub && toHub) {
    const straightKm = haversineKm(fromHub, toHub);
    if (straightKm < 5) return 50;
    return Math.max(50, Math.round((straightKm * 1.28) / 5) * 5);
  }

  const sameRegion =
    origin.region && destination.region && origin.region.trim().toLowerCase() === destination.region.trim().toLowerCase();
  return sameRegion ? 65 : 200;
}

/** Minimum distance (km) accepted from buyer input for a corridor (50% of estimated route, at least 50 km). */
export function getMinAllowedDistanceKm(estimatedKm: number): number {
  return Math.max(50, Math.round(estimatedKm * 0.5));
}

/** Compute weight-and-distance transport fee ((weightKg / 100) × distanceKm × ratePerKm) and exact buyer/farmer shares. */
export function calculateTransportSplit({
  weightKg = 100,
  distanceKm = 0,
  ratePerKm = 0,
  buyerTransportPercent = 50,
  overrideTotalFee
}: TransportSplitInput): TransportSplitResult {
  const cleanWeightKg = Math.max(1, Math.round(weightKg * 10) / 10);
  const cleanDistance = Math.max(0, Math.round(distanceKm * 10) / 10);
  const cleanRate = Math.max(0, Math.round(ratePerKm * 100) / 100);
  const buyerPercent = Math.min(100, Math.max(0, Math.round(buyerTransportPercent * 10) / 10));
  const farmerPercent = Math.round((100 - buyerPercent) * 10) / 10;

  const baseTotal =
    overrideTotalFee !== undefined
      ? Math.max(0, Math.round(overrideTotalFee * 100) / 100)
      : Math.round((cleanWeightKg / 100) * cleanDistance * cleanRate * 100) / 100;

  const buyerFee = Math.round(baseTotal * (buyerPercent / 100) * 100) / 100;
  const farmerFee = Math.round((baseTotal - buyerFee) * 100) / 100;

  return {
    weightKg: cleanWeightKg,
    distanceKm: cleanDistance,
    ratePerKm: cleanRate,
    totalFee: baseTotal,
    buyerPercent,
    farmerPercent,
    buyerFee,
    farmerFee
  };
}
