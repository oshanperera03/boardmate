import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { PropertyReview } from '../../types/review'

export interface PropertyRatingSummary {
  averageRating: number
  reviewCount: number
}

export async function getPropertyReviews(propertyId: string): Promise<PropertyReview[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('reviews')
    .select('*')
    .eq('property_id', propertyId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<PropertyReview>(row))
}

export async function getPropertyRatingSummaries(propertyIds: string[]): Promise<Record<string, PropertyRatingSummary>> {
  if (propertyIds.length === 0) return {}
  const { data, error } = await (await getSupabaseClient())
    .from('reviews')
    .select('property_id, rating')
    .in('property_id', propertyIds)
  if (error) throw error

  const totals: Record<string, { ratingTotal: number; reviewCount: number }> = {}
  for (const row of data ?? []) {
    const current = totals[row.property_id] || { ratingTotal: 0, reviewCount: 0 }
    current.ratingTotal += row.rating
    current.reviewCount += 1
    totals[row.property_id] = current
  }

  const summaries: Record<string, PropertyRatingSummary> = {}
  for (const [propertyId, total] of Object.entries(totals)) {
    summaries[propertyId] = {
      averageRating: total.ratingTotal / total.reviewCount,
      reviewCount: total.reviewCount,
    }
  }
  return summaries
}

export async function savePropertyReview(input: {
  propertyId: string
  bookingId: string
  studentName: string
  rating: number
  comment: string
  existingReview?: PropertyReview
}): Promise<void> {
  const client = await getSupabaseClient()
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!user) throw new Error('Please sign in again.')
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) {
    throw new Error('Choose a rating from 1 to 5 stars.')
  }
  const comment = input.comment.trim()
  if (comment.length < 10 || comment.length > 1000) {
    throw new Error('Your review must be between 10 and 1,000 characters.')
  }
  if (!input.propertyId || !input.bookingId || !input.studentName.trim()) {
    throw new Error('The review details are incomplete.')
  }
  if (input.existingReview && (
    input.existingReview.propertyId !== input.propertyId
    || input.existingReview.studentId !== user.id
  )) {
    throw new Error('The review does not belong to this student and property.')
  }

  const { error } = await client.from('reviews').upsert({
    ...(input.existingReview ? { id: input.existingReview.id } : {}),
    property_id: input.propertyId,
    student_id: user.id,
    student_name: input.studentName.trim(),
    booking_id: input.bookingId,
    rating: input.rating,
    comment,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'property_id,student_id' })
  if (error) throw error
}
