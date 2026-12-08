export type BookingStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'expired' | 'completed'

export interface BookingDocument {
  id?: string
  bookingId: string
  studentId: string
  ownerId: string
  propertyId: string
  roomId: string
  studentName: string
  studentEmail: string
  studentPhone: string
  numberOfOccupants: number
  moveInDate: string
  expectedDuration: string
  studentMessage: string
  bookingStatus: BookingStatus
  rejectionReason: string | null
  paymentConfirmed?: boolean
  occupancyConfirmedAt?: string | null
  monthlyRentSnapshot?: number | null
  advanceMonthsSnapshot?: number | null
  grossAdvanceRentSnapshot?: number | null
  commissionPercentageSnapshot?: number | null
  commissionAmountSnapshot?: number | null
  netOwnerAmountSnapshot?: number | null
  additionalChargesSnapshot?: number | null
  securityDepositSnapshot?: number | null
  securityDepositRefundableSnapshot?: boolean | null
  studentTotalPaymentSnapshot?: number | null
  bookingCreditAppliedSnapshot?: number
  initialPaymentCreditAppliedSnapshot?: number
  financialAcknowledgedAt?: string | null
  visitStatus?: 'not_requested' | 'requested' | 'accepted' | 'rescheduled' | 'completed' | 'student_absent' | 'cancelled'
  visitRequestedAt?: string | null
  visitScheduledAt?: string | null
  visitOwnerReason?: string | null
  decisionStartedAt?: string | null
  decisionExpiresAt?: string | null
  decisionExtended?: boolean
  studentPaymentStatus?: 'not_required' | 'pending' | 'verified' | 'failed' | 'refunded'
  refundStatus?: 'none' | 'requested' | 'pending' | 'processed' | 'rejected'
  creditAmountSnapshot?: number
  adminApprovalStatus?: 'not_required' | 'pending' | 'approved' | 'rejected'
  commissionProofStatus?: 'not_submitted' | 'pending' | 'approved' | 'rejected'
  createdAt: string | null
  updatedAt: string | null
}

export interface NotificationDocument {
  id?: string
  recipientId?: string
  userId?: string
  title: string
  message: string
  type: string
  bookingId?: string | null
  relatedBookingId?: string | null
  propertyId?: string | null
  isRead: boolean
  createdAt: string | null
}
