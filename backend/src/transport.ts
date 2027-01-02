export interface TransportSplitInput {
  distanceKm?: number;
  ratePerKm?: number;
  buyerTransportPercent?: number;
  overrideTotalFee?: number;
}

export interface TransportSplitResult {
  distanceKm: number;
  ratePerKm: number;
  totalFee: number;
  buyerPercent: number;
  farmerPercent: number;
  buyerFee: number;
  farmerFee: number;
}

/** Compute kilometer-based transport fee and exact buyer/farmer percentage shares. */
export function calculateTransportSplit({
  distanceKm = 0,
  ratePerKm = 0,
  buyerTransportPercent = 50,
  overrideTotalFee
}: TransportSplitInput): TransportSplitResult {
  const cleanDistance = Math.max(0, Math.round(distanceKm * 10) / 10);
  const cleanRate = Math.max(0, Math.round(ratePerKm * 100) / 100);
  const buyerPercent = Math.min(100, Math.max(0, Math.round(buyerTransportPercent * 10) / 10));
  const farmerPercent = Math.round((100 - buyerPercent) * 10) / 10;

  const baseTotal =
    overrideTotalFee !== undefined
      ? Math.max(0, Math.round(overrideTotalFee * 100) / 100)
      : Math.round(cleanDistance * cleanRate * 100) / 100;

  const buyerFee = Math.round(baseTotal * (buyerPercent / 100) * 100) / 100;
  const farmerFee = Math.round((baseTotal - buyerFee) * 100) / 100;

  return {
    distanceKm: cleanDistance,
    ratePerKm: cleanRate,
    totalFee: baseTotal,
    buyerPercent,
    farmerPercent,
    buyerFee,
    farmerFee
  };
}
