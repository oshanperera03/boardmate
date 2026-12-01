export interface PropertyReview {
  id: string
  propertyId: string
  studentId: string
  studentName: string
  bookingId: string
  rating: number
  comment: string
  createdAt: string | null
  updatedAt: string | null
}
