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
