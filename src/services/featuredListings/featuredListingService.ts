import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { FeaturedListingDocument } from '../../types/featuredListing'
import type { PropertyDocument } from '../../types/property'
import type { RoomDocument } from '../../types/room'
import { toProfile } from '../users/userService'

export interface FeaturedListingReviewItem {
  listing: FeaturedListingDocument
  roomName: string
  propertyName: string
  ownerName: string
  ownerEmail: string
  canApprove: boolean
}

export async function getOwnerFeaturedListings(ownerId?: string): Promise<FeaturedListingDocument[]> {
  const client = await getSupabaseClient()
  let query = client.from('featured_listings').select('*')
  if (ownerId) query = query.eq('owner_id', ownerId)
  const { data, error } = await query.order('payment_marked_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<FeaturedListingDocument>(row))
}

export async function getPendingFeaturedListings(): Promise<FeaturedListingDocument[]> {
  const { data, error } = await (await getSupabaseClient()).from('featured_listings')
    .select('*')
    .eq('status', 'pending')
    .order('payment_marked_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<FeaturedListingDocument>(row))
}

export async function getFeaturedRoomIds(): Promise<string[]> {
  const { data, error } = await (await getSupabaseClient()).from('featured_listings')
    .select('room_id')
    .eq('status', 'approved')
    .gt('expires_at', new Date().toISOString())
  if (error) throw error
  return (data ?? []).map((row) => row.room_id)
}

export async function getFeaturedListingReviewItems(): Promise<FeaturedListingReviewItem[]> {
  const listings = await getPendingFeaturedListings()
  if (listings.length === 0) return []
  const client = await getSupabaseClient()
  const roomIds = listings.map((listing) => listing.roomId)
  const propertyIds = [...new Set(listings.map((listing) => listing.propertyId))]
  const ownerIds = [...new Set(listings.map((listing) => listing.ownerId))]
  const [roomsResult, propertiesResult, profilesResult] = await Promise.all([
    client.from('rooms').select('*').in('id', roomIds),
    client.from('properties').select('*').in('id', propertyIds),
    client.from('profiles').select('*').in('id', ownerIds),
  ])
  if (roomsResult.error) throw roomsResult.error
  if (propertiesResult.error) throw propertiesResult.error
  if (profilesResult.error) throw profilesResult.error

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

  return listings.map((listing) => {
    const room = rooms.get(listing.roomId)
    const property = properties.get(listing.propertyId)
    const owner = profiles.get(listing.ownerId)
    return {
      listing,
      roomName: room?.roomName || 'Room no longer available',
      propertyName: property?.propertyName || 'Boarding property',
      ownerName: owner?.fullName || 'Owner',
      ownerEmail: owner?.email || '',
      canApprove: Boolean(room?.isActive && room.availableSpaces > 0 && property?.approvalStatus === 'approved'),
    }
  })
}

export async function markFeaturedListingPaid(roomId: string): Promise<void> {
  const { error } = await (await getSupabaseClient()).rpc('owner_mark_featured_paid', {
    target_room_id: roomId,
  })
  if (error) throw error
}

export async function reviewFeaturedListing(
  roomId: string,
  decision: 'approve' | 'reject',
): Promise<void> {
  const { error } = await (await getSupabaseClient()).rpc('admin_review_featured_listing', {
    target_room_id: roomId,
    decision,
  })
  if (error) throw error
}
