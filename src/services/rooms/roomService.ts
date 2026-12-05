import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { PropertyDocument } from '../../types/property'
import type { RoomAvailabilityStatus, RoomDocument, RoomInput } from '../../types/room'

function toRoom(row: Record<string, unknown>): RoomDocument {
  return fromDatabaseRow<RoomDocument>(row)
}
async function getCurrentOwnerId(): Promise<string> {
  const { data: { user }, error } = await (await getSupabaseClient()).auth.getUser()
  if (error) throw error
  if (!user) throw new Error('You must be signed in to manage rooms.')
  return user.id
}

export function calculateAvailableSpaces(maximumOccupants: number, currentOccupants: number): number {
  return maximumOccupants - currentOccupants
}

export function calculateAvailabilityStatus(
  maximumOccupants: number,
  currentOccupants: number,
  temporarilyUnavailable = false,
): RoomAvailabilityStatus {
  if (temporarilyUnavailable) return 'temporarily_unavailable'
  const availableSpaces = calculateAvailableSpaces(maximumOccupants, currentOccupants)
  if (availableSpaces === 0) return 'occupied'
  return currentOccupants === 0 ? 'available' : 'partially_available'
}

function validateRoomInput(input: RoomInput): void {
  if (!input.propertyId.trim()) throw new Error('Select a boarding property.')
  if (!input.roomName.trim()) throw new Error('Enter a room name or number.')
  if (!Number.isInteger(input.maximumOccupants) || input.maximumOccupants < 1) throw new Error('Maximum occupants must be at least 1.')
  if (!Number.isInteger(input.currentOccupants) || input.currentOccupants < 0 || input.currentOccupants > input.maximumOccupants) {
    throw new Error('Current occupants must be between 0 and the maximum capacity.')
  }
  if (input.monthlyPrice < 0 || input.advancePayment < 0) {
    throw new Error('Prices cannot be negative.')
  }
  if (!Number.isInteger(input.advanceMonthsRequired) || input.advanceMonthsRequired < 1) {
    throw new Error('Advance period must be at least 1 month.')
  }
}

async function assertOwnedProperty(propertyId: string, ownerId: string): Promise<PropertyDocument> {
  const { data, error } = await (await getSupabaseClient())
    .from('properties')
    .select('*')
    .eq('id', propertyId)
    .eq('owner_id', ownerId)
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Error('The selected property could not be found or does not belong to you.')
  return fromDatabaseRow<PropertyDocument>(data)
}

export async function getOwnerRooms(ownerId?: string): Promise<RoomDocument[]> {
  const uid = ownerId || await getCurrentOwnerId()
  const { data, error } = await (await getSupabaseClient())
    .from('rooms')
    .select('*')
    .eq('owner_id', uid)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map(toRoom)
}

export async function getOwnerRoom(roomId: string, ownerId?: string): Promise<RoomDocument | null> {
  const uid = ownerId || await getCurrentOwnerId()
  const { data, error } = await (await getSupabaseClient())
    .from('rooms')
    .select('*')
    .eq('id', roomId)
    .eq('owner_id', uid)
    .maybeSingle()
  if (error) throw error
  return data ? toRoom(data) : null
}

export async function createRoom(input: RoomInput): Promise<string> {
  const ownerId = await getCurrentOwnerId()
  validateRoomInput(input)
  await assertOwnedProperty(input.propertyId, ownerId)
  const { data, error } = await (await getSupabaseClient())
    .from('rooms')
    .insert({
      property_id: input.propertyId,
      owner_id: ownerId,
      room_name: input.roomName,
      room_type: input.roomType,
      monthly_price: input.monthlyPrice,
      advance_payment: input.advancePayment,
      advance_months_required: input.advanceMonthsRequired,
      gross_advance_rent: input.monthlyPrice * input.advanceMonthsRequired,
      additional_payment_conditions: input.additionalPaymentConditions.trim(),
      commission_agreement_version: '1.0',
      commission_agreement_accepted_at: new Date().toISOString(),
      utilities_included: input.utilitiesIncluded,
      maximum_occupants: input.maximumOccupants,
      current_occupants: input.currentOccupants,
      available_spaces: calculateAvailableSpaces(input.maximumOccupants, input.currentOccupants),
      gender_policy: input.genderPolicy,
      sharing_arrangement: input.sharingArrangement,
      facilities: input.facilities,
      image_url: input.imageUrl ?? null,
      availability_status: calculateAvailabilityStatus(input.maximumOccupants, input.currentOccupants),
      is_active: true,
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

export async function updateRoom(roomId: string, input: RoomInput, temporarilyUnavailable = false): Promise<void> {
  const ownerId = await getCurrentOwnerId()
  validateRoomInput(input)
  await assertOwnedProperty(input.propertyId, ownerId)
  const { error } = await (await getSupabaseClient())
    .from('rooms')
    .update({
      property_id: input.propertyId,
      room_name: input.roomName,
      room_type: input.roomType,
      monthly_price: input.monthlyPrice,
      advance_payment: input.advancePayment,
      advance_months_required: input.advanceMonthsRequired,
      gross_advance_rent: input.monthlyPrice * input.advanceMonthsRequired,
      additional_payment_conditions: input.additionalPaymentConditions.trim(),
      commission_agreement_version: '1.0',
      commission_agreement_accepted_at: new Date().toISOString(),
      utilities_included: input.utilitiesIncluded,
      maximum_occupants: input.maximumOccupants,
      current_occupants: input.currentOccupants,
      available_spaces: calculateAvailableSpaces(input.maximumOccupants, input.currentOccupants),
      gender_policy: input.genderPolicy,
      sharing_arrangement: input.sharingArrangement,
      facilities: input.facilities,
      image_url: input.imageUrl ?? null,
      availability_status: calculateAvailabilityStatus(input.maximumOccupants, input.currentOccupants, temporarilyUnavailable),
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId)
    .eq('owner_id', ownerId)
  if (error) throw error
}

export async function updateRoomAvailability(roomId: string, status: RoomAvailabilityStatus): Promise<void> {
  const ownerId = await getCurrentOwnerId()
  const room = await getOwnerRoom(roomId, ownerId)
  if (!room) throw new Error('Room not found or you do not have permission to edit it.')
  if (status !== 'temporarily_unavailable' && status !== calculateAvailabilityStatus(room.maximumOccupants, room.currentOccupants)) {
    throw new Error('This availability status does not match the room occupancy.')
  }
  const { error } = await (await getSupabaseClient()).from('rooms')
    .update({ availability_status: status, updated_at: new Date().toISOString() })
    .eq('id', roomId)
    .eq('owner_id', ownerId)
  if (error) throw error
}

export async function deleteRoom(roomId: string): Promise<void> {
  const ownerId = await getCurrentOwnerId()
  const room = await getOwnerRoom(roomId, ownerId)
  if (!room) throw new Error('Room not found or you do not have permission to delete it.')
  if (room.currentOccupants > 0) throw new Error('Rooms with occupants cannot be deleted.')
  const { error } = await (await getSupabaseClient()).from('rooms')
    .delete()
    .eq('id', roomId)
    .eq('owner_id', ownerId)
  if (error) throw error
}
