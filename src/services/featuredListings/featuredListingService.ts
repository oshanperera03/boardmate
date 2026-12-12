import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type {
  FeaturedPropertyDocument,
  FeaturedPropertyPaymentDocument,
  LegacyFeaturedListingDocument,
} from '../../types/featuredProperty'
import type { PropertyDocument } from '../../types/property'
import type { RoomDocument } from '../../types/room'
import { toProfile } from '../users/userService'

const paymentProofBucket = 'featured-payment-proofs'
const maximumPaymentProofSize = 5 * 1024 * 1024
const paymentProofTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

export interface FeaturedPropertyReviewItem {
  promotion: FeaturedPropertyDocument
  propertyName: string
  propertyCity: string
  ownerName: string
  ownerEmail: string
  paymentProofUrl: string | null
  canApprove: boolean
}

export interface LegacyFeaturedListingReviewItem {
  promotion: LegacyFeaturedListingDocument
  propertyName: string
  propertyCity: string
  roomName: string
  ownerName: string
  ownerEmail: string
  paymentProofUrl: string | null
  canApprove: boolean
}

export async function getOwnerFeaturedProperties(ownerId: string): Promise<FeaturedPropertyDocument[]> {
  const { data, error } = await (await getSupabaseClient()).from('featured_properties')
    .select('*')
    .eq('owner_id', ownerId)
    .order('payment_marked_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<FeaturedPropertyDocument>(row))
}

export async function getOwnerFeaturedPropertyPayments(
  ownerId: string,
): Promise<FeaturedPropertyPaymentDocument[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('featured_property_payments')
    .select('*')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<FeaturedPropertyPaymentDocument>(row))
}

export async function getOwnerFeaturedPropertyPayment(
  ownerId: string,
  orderId: string,
): Promise<FeaturedPropertyPaymentDocument | null> {
  const { data, error } = await (await getSupabaseClient())
    .from('featured_property_payments')
    .select('*')
    .eq('owner_id', ownerId)
    .eq('order_id', orderId)
    .maybeSingle()
  if (error) throw error
  return data ? fromDatabaseRow<FeaturedPropertyPaymentDocument>(data) : null
}

export interface EpayCheckout {
  checkoutUrl: string
}

export type EpayPaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'disputed'

export async function createFeaturedPropertyEpayCheckout(
  propertyId: string,
  startDate: string,
): Promise<EpayCheckout> {
  const { data, error } = await (await getSupabaseClient())
    .functions.invoke<EpayCheckout>('epay-checkout', {
      body: { propertyId, startDate },
    })
  if (error) throw error
  if (!data?.checkoutUrl) {
    throw new Error('ePay did not return a checkout URL.')
  }
  return data
}

export async function reconcileFeaturedPropertyEpayPayment(
  orderId: string,
): Promise<EpayPaymentStatus> {
  const { data, error } = await (await getSupabaseClient())
    .functions.invoke<{ status: EpayPaymentStatus }>('epay-payment-status', {
      body: { orderId },
    })
  if (error) throw error
  if (!data?.status) {
    throw new Error('ePay did not return a payment status.')
  }
  return data.status
}

export async function getPendingFeaturedProperties(): Promise<FeaturedPropertyDocument[]> {
  const { data, error } = await (await getSupabaseClient()).from('featured_properties')
    .select('*')
    .eq('status', 'pending')
    .order('payment_marked_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<FeaturedPropertyDocument>(row))
}

export async function getFeaturedPropertyIds(): Promise<string[]> {
  const now = new Date().toISOString()
  const client = await getSupabaseClient()
  const [propertyPromotions, legacyPromotions] = await Promise.all([
    client.from('featured_properties')
      .select('property_id')
      .eq('status', 'approved')
      .lte('starts_at', now)
      .gt('expires_at', now),
    client.from('featured_listings')
      .select('property_id')
      .eq('status', 'approved')
      .lte('starts_at', now)
      .gt('expires_at', now),
  ])
  if (propertyPromotions.error) throw propertyPromotions.error
  if (legacyPromotions.error) throw legacyPromotions.error
  return [...new Set([
    ...(propertyPromotions.data ?? []).map((row) => row.property_id),
    ...(legacyPromotions.data ?? []).map((row) => row.property_id),
  ])]
}

export async function getFeaturedPropertyReviewItems(): Promise<FeaturedPropertyReviewItem[]> {
  const promotions = await getPendingFeaturedProperties()
  if (promotions.length === 0) return []

  const client = await getSupabaseClient()
  const propertyIds = promotions.map((promotion) => promotion.propertyId)
  const ownerIds = [...new Set(promotions.map((promotion) => promotion.ownerId))]
  const [propertiesResult, profilesResult, proofsResult, roomsResult] = await Promise.all([
    client.from('properties').select('*').in('id', propertyIds),
    client.from('profiles').select('*').in('id', ownerIds),
    client.from('featured_property_payment_proofs').select('property_id, proof_path').in('property_id', propertyIds),
    client.from('rooms').select('property_id')
      .in('property_id', propertyIds)
      .eq('is_active', true)
      .gt('available_spaces', 0)
      .eq('availability_status', 'available'),
  ])
  if (propertiesResult.error) throw propertiesResult.error
  if (profilesResult.error) throw profilesResult.error
  if (proofsResult.error) throw proofsResult.error
  if (roomsResult.error) throw roomsResult.error

  const properties = new Map((propertiesResult.data ?? []).map((row) => {
    const property = fromDatabaseRow<PropertyDocument & { id: string }>(row)
    return [property.id, property]
  }))
  const profiles = new Map((profilesResult.data ?? []).map((row) => {
    const profile = toProfile(row)
    return [profile.uid, profile]
  }))
  const proofPaths = new Map((proofsResult.data ?? []).map((row) => [row.property_id, row.proof_path]))
  const eligiblePropertyIds = new Set((roomsResult.data ?? []).map((row) => row.property_id))

  const paymentProofUrls = await Promise.all(promotions.map((promotion) => {
    const proofPath = proofPaths.get(promotion.propertyId)
    return proofPath ? getFeaturedPaymentProofUrl(proofPath) : Promise.resolve(null)
  }))

  return promotions.map((promotion, index) => {
    const property = properties.get(promotion.propertyId)
    const owner = profiles.get(promotion.ownerId)
    return {
      promotion,
      propertyName: property?.propertyName || 'Boarding property',
      propertyCity: property?.location.city || '',
      ownerName: owner?.fullName || 'Owner',
      ownerEmail: owner?.email || '',
      paymentProofUrl: paymentProofUrls[index],
      canApprove: Boolean(property?.approvalStatus === 'approved' && eligiblePropertyIds.has(promotion.propertyId)),
    }
  })
}

export async function getPendingLegacyFeaturedListings(): Promise<LegacyFeaturedListingDocument[]> {
  const { data, error } = await (await getSupabaseClient()).from('featured_listings')
    .select('*')
    .eq('status', 'pending')
    .order('payment_marked_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<LegacyFeaturedListingDocument>(row))
}

export async function getLegacyFeaturedListingReviewItems(): Promise<LegacyFeaturedListingReviewItem[]> {
  const promotions = await getPendingLegacyFeaturedListings()
  if (promotions.length === 0) return []

  const client = await getSupabaseClient()
  const roomIds = promotions.map((promotion) => promotion.roomId)
  const propertyIds = [...new Set(promotions.map((promotion) => promotion.propertyId))]
  const ownerIds = [...new Set(promotions.map((promotion) => promotion.ownerId))]
  const [roomsResult, propertiesResult, profilesResult, proofsResult] = await Promise.all([
    client.from('rooms').select('*').in('id', roomIds),
    client.from('properties').select('*').in('id', propertyIds),
    client.from('profiles').select('*').in('id', ownerIds),
    client.from('featured_listing_payment_proofs').select('room_id, proof_path').in('room_id', roomIds),
  ])
  if (roomsResult.error) throw roomsResult.error
  if (propertiesResult.error) throw propertiesResult.error
  if (profilesResult.error) throw profilesResult.error
  if (proofsResult.error) throw proofsResult.error

  const rooms = new Map((roomsResult.data ?? []).map((row) => {
    const room = fromDatabaseRow<RoomDocument & { id: string }>(row)
    return [room.id, room]
  }))
  const properties = new Map((propertiesResult.data ?? []).map((row) => {
    const property = fromDatabaseRow<PropertyDocument & { id: string }>(row)
    return [property.id, property]
  }))
  const profiles = new Map((profilesResult.data ?? []).map((row) => {
    const profile = toProfile(row)
    return [profile.uid, profile]
  }))
  const proofPaths = new Map((proofsResult.data ?? []).map((row) => [row.room_id, row.proof_path]))
  const paymentProofUrls = await Promise.all(promotions.map((promotion) => {
    const proofPath = proofPaths.get(promotion.roomId)
    return proofPath ? getFeaturedPaymentProofUrl(proofPath) : Promise.resolve(null)
  }))

  return promotions.map((promotion, index) => {
    const room = rooms.get(promotion.roomId)
    const property = properties.get(promotion.propertyId)
    const owner = profiles.get(promotion.ownerId)
    return {
      promotion,
      propertyName: property?.propertyName || 'Boarding property',
      propertyCity: property?.location.city || '',
      roomName: room?.roomName || 'Room',
      ownerName: owner?.fullName || 'Owner',
      ownerEmail: owner?.email || '',
      paymentProofUrl: paymentProofUrls[index],
      canApprove: Boolean(room?.isActive && room.availableSpaces > 0 && property?.approvalStatus === 'approved'),
    }
  })
}

export async function uploadFeaturedPaymentProof(file: File, ownerId: string): Promise<string> {
  if (!paymentProofTypes.has(file.type)) throw new Error('Upload a JPEG, PNG, or WebP screenshot.')
  if (file.size > maximumPaymentProofSize) throw new Error('The payment screenshot must be 5 MB or smaller.')

  const client = await getSupabaseClient()
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!user || user.id !== ownerId) throw new Error('You must be signed in as this owner to upload payment proof.')

  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
  const objectPath = `${ownerId}/${crypto.randomUUID()}.${extension}`
  const { error } = await client.storage.from(paymentProofBucket).upload(objectPath, file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw error
  return objectPath
}

export async function removeFeaturedPaymentProof(path: string): Promise<void> {
  const { error } = await (await getSupabaseClient()).storage.from(paymentProofBucket).remove([path])
  if (error) throw error
}

export async function getFeaturedPaymentProofUrl(path: string): Promise<string> {
  const { data, error } = await (await getSupabaseClient())
    .storage.from(paymentProofBucket).createSignedUrl(path, 60 * 60)
  if (error) throw error
  return data.signedUrl
}

export async function submitFeaturedPropertyPromotion(
  propertyId: string,
  paymentProofPath: string,
  startDate: string,
): Promise<void> {
  const { error } = await (await getSupabaseClient()).rpc('owner_mark_featured_property_paid', {
    target_property_id: propertyId,
    target_payment_proof_path: paymentProofPath,
    target_start_date: startDate,
  })
  if (error) throw error
}

export async function reviewFeaturedPropertyPromotion(
  propertyId: string,
  decision: 'approve' | 'reject',
): Promise<void> {
  const { error } = await (await getSupabaseClient()).rpc('admin_review_featured_property', {
    target_property_id: propertyId,
    decision,
  })
  if (error) throw error
}

export async function reviewLegacyFeaturedListing(
  roomId: string,
  decision: 'approve' | 'reject',
): Promise<void> {
  const { error } = await (await getSupabaseClient()).rpc('admin_review_featured_listing', {
    target_room_id: roomId,
    decision,
  })
  if (error) throw error
}
