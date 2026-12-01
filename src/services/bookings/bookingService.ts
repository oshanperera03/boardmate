import type { RealtimeChannel } from '@supabase/supabase-js'
import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { BookingDocument, NotificationDocument } from '../../types/booking'

type Row = Record<string, unknown>

function toBooking(row: Row): BookingDocument {
  const booking = fromDatabaseRow<BookingDocument & { id: string }>(row)
  return { ...booking, bookingId: booking.id }
}

function toNotification(row: Row): NotificationDocument {
  const notification = fromDatabaseRow<NotificationDocument & { id: string }>(row)
  return {
    ...notification,
    recipientId: notification.recipientId,
    bookingId: notification.bookingId ?? null,
    relatedBookingId: notification.bookingId ?? null,
  }
}

async function callBookingRpc(name: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await (await getSupabaseClient()).rpc(name, args)
  if (error) throw error
}

export async function submitBookingRequest(input: {
  propertyId: string
  roomId: string
  studentPhone: string
  moveInDate: string
  expectedDuration: string
  numberOfOccupants: number
  studentMessage: string
}): Promise<{ success: true; bookingId: string }> {
  const { data, error } = await (await getSupabaseClient()).rpc('submit_booking', {
    target_property_id: input.propertyId,
    target_room_id: input.roomId,
    student_phone: input.studentPhone.trim(),
    move_in_date: input.moveInDate,
    expected_duration: input.expectedDuration.trim(),
    occupants: input.numberOfOccupants,
    student_message: input.studentMessage.trim(),
  })
  if (error) throw error
  return { success: true, bookingId: data }
}

export async function acceptBooking(bookingId: string): Promise<void> {
  await callBookingRpc('owner_accept_booking', { target_booking_id: bookingId })
}

export async function confirmPaymentAndOccupancy(bookingId: string): Promise<void> {
  await callBookingRpc('owner_confirm_booking', { target_booking_id: bookingId })
}

export async function rejectBooking(bookingId: string, reason = ''): Promise<void> {
  if (reason.length > 1000) throw new Error('The rejection reason is too long.')
  await callBookingRpc('owner_reject_booking', { target_booking_id: bookingId, reason: reason.trim() })
}

export async function cancelAcceptedBookingByOwner(bookingId: string, reason = ''): Promise<void> {
  if (reason.length > 1000) throw new Error('The cancellation reason is too long.')
  await callBookingRpc('owner_cancel_accepted_booking', { target_booking_id: bookingId, reason: reason.trim() })
}

export async function cancelBooking(bookingId: string): Promise<void> {
  await callBookingRpc('student_cancel_booking', { target_booking_id: bookingId })
}

export async function expireBooking(bookingId: string): Promise<void> {
  await callBookingRpc('owner_expire_booking', { target_booking_id: bookingId })
}

export async function getStudentBookings(studentId: string): Promise<BookingDocument[]> {
  const { data, error } = await (await getSupabaseClient()).from('bookings')
    .select('*')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map(toBooking)
}

export async function getOwnerBookings(ownerId: string): Promise<BookingDocument[]> {
  const { data, error } = await (await getSupabaseClient()).from('bookings')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map(toBooking)
}

export async function getBookingNames(
  propertyIds: string[],
  roomIds: string[],
): Promise<{ propertyNames: Record<string, string>; roomNames: Record<string, string> }> {
  const client = await getSupabaseClient()
  const uniquePropertyIds = [...new Set(propertyIds)]
  const uniqueRoomIds = [...new Set(roomIds)]
  const [propertiesResult, roomsResult] = await Promise.all([
    uniquePropertyIds.length
      ? client.from('properties').select('id,property_name').in('id', uniquePropertyIds)
      : Promise.resolve({ data: [], error: null }),
    uniqueRoomIds.length
      ? client.from('rooms').select('id,room_name').in('id', uniqueRoomIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (propertiesResult.error) throw propertiesResult.error
  if (roomsResult.error) throw roomsResult.error
  return {
    propertyNames: Object.fromEntries((propertiesResult.data ?? []).map((row) => [row.id, row.property_name])),
    roomNames: Object.fromEntries((roomsResult.data ?? []).map((row) => [row.id, row.room_name])),
  }
}

async function loadNotificationHistory(
  userId: string,
  pageSize: number,
  offset: number,
): Promise<{ items: NotificationDocument[]; cursor: number | null }> {
  const { data, error } = await (await getSupabaseClient()).from('notifications')
    .select('*')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1)
  if (error) throw error
  const items = (data ?? []).map(toNotification)
  return {
    items,
    cursor: items.length === pageSize ? offset + items.length : null,
  }
}

export function subscribeToNotifications(
  userId: string,
  callback: (items: NotificationDocument[]) => void,
  onError?: (message: string) => void,
): () => void {
  let stopped = false
  let channel: RealtimeChannel | null = null

  const refresh = async (client: Awaited<ReturnType<typeof getSupabaseClient>>) => {
    const { data, error } = await client.from('notifications')
      .select('*')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(20)
    if (stopped) return
    if (error) {
      onError?.(error.message)
      return
    }
    callback((data ?? []).map(toNotification))
  }

  void getSupabaseClient().then((client) => {
    if (stopped) return
    channel = client.channel(`notifications:${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${userId}`,
      }, () => { void refresh(client) })
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          onError?.(error?.message || `Notification updates failed (${status}).`)
        }
      })
    void refresh(client)
  }).catch((error: unknown) => {
    if (!stopped) onError?.(error instanceof Error ? error.message : 'Unable to load notifications.')
  })

  return () => {
    stopped = true
    const activeChannel = channel
    if (activeChannel) {
      void getSupabaseClient().then((client) => client.removeChannel(activeChannel))
    }
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const { error } = await (await getSupabaseClient()).from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
  if (error) throw error
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const { error } = await (await getSupabaseClient()).from('notifications')
    .update({ is_read: true })
    .eq('recipient_id', userId)
    .eq('is_read', false)
  if (error) throw error
}

export async function getNotificationHistory(
  userId: string,
  pageSize = 20,
  cursor?: number | null,
): Promise<{ items: NotificationDocument[]; cursor: number | null }> {
  return loadNotificationHistory(userId, pageSize, cursor ?? 0)
}
