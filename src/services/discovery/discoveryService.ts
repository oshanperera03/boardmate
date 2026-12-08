import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { PropertyDocument } from '../../types/property'
import type { RoomDocument } from '../../types/room'

export interface PublicPlatformStats {
  registeredStudents: number
  approvedBoardings: number
  studentsHoused: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readPublicCount(value: unknown, label: string): number {
  const count = typeof value === 'string' ? Number(value) : value
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
    throw new Error(`The public ${label} count was invalid.`)
  }
  return count
}

export async function getPublicPlatformStats(): Promise<PublicPlatformStats> {
  const { data, error } = await (await getSupabaseClient())
    .rpc('get_public_platform_stats')
    .single()
  if (error) throw error
  if (!isRecord(data)) throw new Error('The public platform statistics response was invalid.')

  return {
    registeredStudents: readPublicCount(data.registered_students, 'student'),
    approvedBoardings: readPublicCount(data.approved_boardings, 'boarding'),
    studentsHoused: readPublicCount(data.students_housed, 'housed student'),
  }
}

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
    .eq('availability_status', 'available')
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
    .eq('availability_status', 'available')
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<RoomDocument>(row))
}
