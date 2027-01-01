export type UserRole = 'farmer' | 'buyer' | 'transporter' | 'admin';

export type AccountStatus = 'pending' | 'verified' | 'suspended';

export interface UserProfile {
  id: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  role: UserRole;
  accountStatus: AccountStatus;
  region?: string;
  zone?: string;
  woreda?: string;
  address?: string;
  farmName?: string;
  businessName?: string;
  vehicleType?: string;
  vehicleCapacity?: number;
  operatingAreas?: string[];
  verificationDocUrl?: string;
  verificationDocLabel?: string;
}
