import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { PropertyDocument } from '../../types/property'
import type { RoomDocument } from '../../types/room'

export async function getDiscoverableProperties(): Promise<PropertyDocument[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('public_discoverable_properties')
    .select('*')
    .eq('approval_status', 'approved')
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<PropertyDocument>(row))
}

export async function getAvailableRooms(): Promise<RoomDocument[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('rooms')
    .select('*')
    .gt('available_spaces', 0)
    .eq('is_active', true)
    .in('availability_status', ['available', 'partially_available'])
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<RoomDocument>(row))
}

export async function getDiscoverableProperty(propertyId: string): Promise<PropertyDocument | null> {
  const { data, error } = await (await getSupabaseClient())
    .from('public_discoverable_properties')
    .select('*')
    .eq('id', propertyId)
    .eq('approval_status', 'approved')
    .maybeSingle()
  if (error) throw error
  return data ? fromDatabaseRow<PropertyDocument>(data) : null
}

export async function getAvailableRoomsForProperty(propertyId: string): Promise<RoomDocument[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('rooms')
    .select('*')
    .eq('property_id', propertyId)
    .gt('available_spaces', 0)
    .eq('is_active', true)
    .in('availability_status', ['available', 'partially_available'])
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<RoomDocument>(row))
}
