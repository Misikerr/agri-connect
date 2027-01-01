export type OrderStatus =
  | 'requested'
  | 'accepted'
  | 'processing'
  | 'ready_for_pickup'
  | 'in_transit'
  | 'delivered'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  | 'disputed';

export type PaymentStatus = 'unpaid' | 'submitted' | 'verified' | 'refunded';
