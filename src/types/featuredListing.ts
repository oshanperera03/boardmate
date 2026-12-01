export type FeaturedListingStatus = 'pending' | 'approved' | 'rejected'

export interface FeaturedListingDocument {
  id?: string
  roomId: string
  propertyId: string
  ownerId: string
  status: FeaturedListingStatus
  paymentMarkedAt: string | null
  approvedAt: string | null
  expiresAt: string | null
  rejectionReason: string | null
}
