import type { OrderStatus, PaymentStatus } from '@/types/order';

export interface FarmerSummary {
  _id: string;
  fullName: string;
  phoneNumber?: string;
  farmName?: string;
  vehicleType?: string;
  region?: string;
  zone?: string;
  accountStatus?: string;
}

export interface ProductSummary {
  _id: string;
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
  imageUrls: string[];
  transportRatePerKm?: number;
  buyerTransportPercent?: number;
  status?: 'pending' | 'active' | 'rejected' | 'draft';
  farmer: FarmerSummary;
}

export interface OrderSummary {
  _id: string;
  productName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  subtotal: number;
  commissionRate?: number;
  commissionAmount?: number;
  farmerEarnings?: number;
  deliveryRegion: string;
  deliveryZone?: string;
  deliveryAddress: string;
  status: OrderStatus;
  paymentMethod?: 'cash_on_delivery' | 'manual_transfer';
  paymentStatus: PaymentStatus;
  weightKg?: number;
  deliveryDistanceKm?: number;
  deliveryRatePerKm?: number;
  deliveryFee?: number;
  buyerTransportPercent?: number;
  buyerTransportFee?: number;
  farmerTransportFee?: number;
  handoverPin?: string;
  delivery?: {
    status: string;
    weightKg?: number;
    distanceKm?: number;
    ratePerKm?: number;
    offeredFee?: number;
    buyerSharePercent?: number;
    buyerTransportFee?: number;
    farmerTransportFee?: number;
    feeStatus?: string;
    proofNote?: string;
    hasHandoverPin?: boolean;
    transporter?: FarmerSummary;
  } | null;
  reviewed?: boolean;
  createdAt: string;
  buyer: FarmerSummary;
  farmer: FarmerSummary;
  transporter?: FarmerSummary;
}
