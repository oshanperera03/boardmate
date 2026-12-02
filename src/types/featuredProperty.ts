export type FeaturedPropertyPromotionStatus = 'pending' | 'approved' | 'rejected'

export interface FeaturedPropertyDocument {
  propertyId: string
  ownerId: string
  status: FeaturedPropertyPromotionStatus
  paymentMarkedAt: string | null
  startsAt: string
  approvedAt: string | null
  expiresAt: string | null
  rejectionReason: string | null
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
