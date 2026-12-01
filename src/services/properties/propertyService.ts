import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { PropertyDocument, PropertyStats } from '../../types/property'

type PropertyRow = Record<string, unknown>

function toProperty(row: PropertyRow): PropertyDocument {
  return fromDatabaseRow<PropertyDocument>(row)
}

export async function createProperty(
  property: Omit<PropertyDocument, 'id' | 'approvalStatus' | 'rejectionReason' | 'createdAt' | 'updatedAt'> & { ownerId: string },
): Promise<string> {
  const { data, error } = await (await getSupabaseClient())
    .from('properties')
    .insert({
      owner_id: property.ownerId,
      property_name: property.propertyName,
      description: property.description,
      property_type: property.propertyType,
      location: property.location,
      gender_policy: property.genderPolicy,
      room_arrangement: property.roomArrangement,
      separate_floors: property.separateFloors,
      separate_rooms: property.separateRooms,
      shared_bedrooms_allowed: property.sharedBedroomsAllowed,
      facilities: property.facilities,
      images: property.images,
      contact: property.contact,
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

export async function getOwnerProperties(ownerId: string): Promise<PropertyDocument[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('properties')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as PropertyRow[]).map(toProperty)
}

export async function getOwnerPropertyStats(ownerId: string): Promise<PropertyStats> {
  const properties = await getOwnerProperties(ownerId)
  return {
    total: properties.length,
    pending: properties.filter((property) => property.approvalStatus === 'pending').length,
    approved: properties.filter((property) => property.approvalStatus === 'approved').length,
    rejected: properties.filter((property) => property.approvalStatus === 'rejected').length,
  }
}

export async function getPendingProperties(): Promise<PropertyDocument[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('properties')
    .select('*')
    .eq('approval_status', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data as PropertyRow[]).map(toProperty)
}

export async function reviewProperty(
  propertyId: string,
  decision: 'approve' | 'reject',
  reason?: string,
): Promise<void> {
  const normalizedReason = reason?.trim() || null
  if (decision === 'reject' && !normalizedReason) {
    throw new Error('A reason is required when rejecting a property.')
  }
  if (normalizedReason && normalizedReason.length > 1000) {
    throw new Error('The rejection reason is too long.')
  }
  const { error } = await (await getSupabaseClient()).rpc('admin_review_property', {
    target_property_id: propertyId,
    decision,
    reason: normalizedReason,
  })
  if (error) throw error
}
