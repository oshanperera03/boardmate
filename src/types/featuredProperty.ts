export type FeaturedPropertyPromotionStatus = 'pending' | 'approved' | 'rejected'

export interface FeaturedPropertyDocument {
  propertyId: string
  ownerId: string
  status: FeaturedPropertyPromotionStatus
  paymentMethod: 'bank_transfer' | 'epay' | 'payhere'
  paymentOrderId: string | null
  paymentMarkedAt: string | null
  startsAt: string
  approvedAt: string | null
  expiresAt: string | null
  rejectionReason: string | null
}

export interface FeaturedPropertyPaymentDocument {
  orderId: string
  propertyId: string
  ownerId: string
  startDate: string
  amount: number
  currency: 'LKR'
  status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'disputed'
  gatewayPaymentId: string | null
  createdAt: string
  updatedAt: string
}

export interface LegacyFeaturedListingDocument {
  roomId: string
  propertyId: string
  ownerId: string
  status: FeaturedPropertyPromotionStatus
  paymentMarkedAt: string | null
  startsAt: string
  approvedAt: string | null
  expiresAt: string | null
  rejectionReason: string | null
}
