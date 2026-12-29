import type { RealtimeChannel } from '@supabase/supabase-js'
import { getSupabaseClient } from '../supabase/config'
import { fromDatabaseRow } from '../supabase/helpers'
import type { BookingDocument, NotificationDocument } from '../../types/booking'

type Row = Record<string, unknown>

export interface BookingCreditLedgerItem {
  id: string
  sourceBookingId: string | null
  appliedBookingId: string | null
  entryType: 'credit' | 'debit' | 'refund'
  amount: number
  balanceAfter: number
  reference: string | null
  createdAt: string
}

export interface StudentCreditRedemptionRequest {
  id: string
  amount: number
  status: 'pending' | 'paid' | 'rejected'
  rejectionReason: string | null
  createdAt: string
  reviewedAt: string | null
}

export interface CreditRedemptionReviewItem extends StudentCreditRedemptionRequest {
  studentId: string
  studentName: string
  studentEmail: string | null
  bankName: string
  accountName: string
  accountNumber: string
  bankBranch: string
}

export interface PendingCreditRedemptionSummary {
  id: string
  studentName: string
  amount: number
}

export interface PendingCreditRedemptionSummaryResult {
  count: number
  items: PendingCreditRedemptionSummary[]
}

function toBooking(row: Row): BookingDocument {
  const booking = fromDatabaseRow<BookingDocument & { id: string }>(row)
  return { ...booking, bookingId: booking.id }
}

export async function getStudentBookingCredits(studentId: string): Promise<{
  balance: number
  entries: BookingCreditLedgerItem[]
}> {
  const client = await getSupabaseClient()
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!user || user.id !== studentId) throw new Error('You can only view your own booking credits.')

  const { data, error } = await client.from('booking_credit_ledger')
    .select('id,source_booking_id,applied_booking_id,entry_type,amount,balance_after,reference,created_at')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
  if (error) throw error

  const entries = (data ?? []).map((row) => fromDatabaseRow<BookingCreditLedgerItem>(row))
  const balance = entries.reduce((total, entry) => (
    total + (entry.entryType === 'credit' ? entry.amount : -entry.amount)
  ), 0)
  return { balance: Math.max(0, balance), entries }
}

export async function getStudentCreditRedemptionRequests(studentId: string): Promise<StudentCreditRedemptionRequest[]> {
  const client = await getSupabaseClient()
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!user || user.id !== studentId) throw new Error('You can only view your own credit redemption requests.')

  const { data, error } = await client
    .from('booking_credit_redemption_requests')
    .select('id,amount,status,rejection_reason,created_at,reviewed_at')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map((row) => fromDatabaseRow<StudentCreditRedemptionRequest>(row))
}

export async function requestStudentCreditRedemption(input: {
  bankName: string
  accountName: string
  accountNumber: string
  bankBranch: string
}): Promise<string> {
  const { data, error } = await (await getSupabaseClient()).rpc('request_booking_credit_redemption', {
    requested_bank_name: input.bankName.trim(),
    requested_account_name: input.accountName.trim(),
    requested_account_number: input.accountNumber.trim(),
    requested_bank_branch: input.bankBranch.trim(),
  })
  if (error) throw error
  if (typeof data !== 'string' || !data) throw new Error('The credit redemption request could not be confirmed.')
  return data
}

export async function getPendingCreditRedemptions(): Promise<CreditRedemptionReviewItem[]> {
  const client = await getSupabaseClient()
  const { data, error } = await client
    .from('booking_credit_redemption_requests')
    .select('id,student_id,amount,status,rejection_reason,created_at,reviewed_at,bank_name,account_name,account_number,bank_branch')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw error

  const requests = data ?? []
  if (!requests.length) return []
  const studentIds = [...new Set(requests.map((request) => request.student_id))]
  const { data: profiles, error: profilesError } = await client
    .from('profiles')
    .select('id,full_name,email')
    .in('id', studentIds)
  if (profilesError) throw profilesError

  const students = new Map((profiles ?? []).map((student) => [student.id, student]))
  return requests.map((row) => {
    const request = fromDatabaseRow<StudentCreditRedemptionRequest & {
      studentId: string
      bankName: string
      accountName: string
      accountNumber: string
      bankBranch: string
    }>(row)
    const student = students.get(row.student_id)
    return {
      ...request,
      studentId: row.student_id,
      studentName: student?.full_name || 'Student',
      studentEmail: student?.email || null,
    }
  })
}

export async function getPendingCreditRedemptionSummaries(): Promise<PendingCreditRedemptionSummaryResult> {
  const client = await getSupabaseClient()
  const { data: requestRows, count, error } = await client
    .from('booking_credit_redemption_requests')
    .select('id,student_id,amount', { count: 'exact' })
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(5)
  if (error) throw error
  if (count === null) throw new Error('The pending credit redemption count was unavailable.')

  const requests = requestRows ?? []
  if (!requests.length) return { count, items: [] }

  const studentIds = [...new Set(requests.map((request) => request.student_id))]
  const { data: profiles, error: profilesError } = await client
    .from('profiles')
    .select('id,full_name')
    .in('id', studentIds)
  if (profilesError) throw profilesError

  const studentNames = new Map((profiles ?? []).map((student) => [student.id, student.full_name]))
  return {
    count,
    items: requests.map((row) => {
      const amount = Number(row.amount)
      if (!Number.isFinite(amount)) throw new Error('A pending credit redemption amount was invalid.')
      return {
        id: row.id,
        studentName: studentNames.get(row.student_id) || 'Student',
        amount,
      }
    }),
  }
}

export async function reviewCreditRedemptionRequest(
  requestId: string,
  decision: 'paid' | 'reject',
  reason = '',
): Promise<void> {
  await callBookingRpc('admin_review_booking_credit_redemption', {
    target_request_id: requestId,
    decision,
    reason: reason.trim(),
  })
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
  expectedInitialPaymentDue: number
}): Promise<{ success: true; bookingId: string }> {
  const { data, error } = await (await getSupabaseClient()).rpc('submit_booking', {
    target_property_id: input.propertyId,
    target_room_id: input.roomId,
    student_phone: input.studentPhone.trim(),
    move_in_date: input.moveInDate,
    expected_duration: input.expectedDuration.trim(),
    occupants: input.numberOfOccupants,
    student_message: input.studentMessage.trim(),
    expected_initial_payment_due: input.expectedInitialPaymentDue,
  })
  if (error) throw error
  return { success: true, bookingId: data }
}

export interface BookingEpayCheckout {
  checkoutUrl: string
}

export type BookingEpayPaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'disputed' | 'not_found'
export type BookingEpayPaymentLookup =
  | { orderId: string; bookingId?: never }
  | { bookingId: string; orderId?: never }

function isFunctionsHttpError(error: unknown): error is Error & { context: unknown } {
  return error instanceof Error && error.name === 'FunctionsHttpError' && 'context' in error
}

async function getBookingEpayFunctionError(error: Error & { context: unknown }): Promise<Error> {
  const response: unknown = error.context
  if (!(response instanceof Response)) return error

  try {
    const body: unknown = await response.clone().json()
    if (
      typeof body === 'object'
      && body !== null
      && 'error' in body
      && typeof body.error === 'string'
    ) {
      return new Error(body.error)
    }
  } catch {
    return new Error(`Payment status check failed (HTTP ${response.status}).`)
  }

  return new Error(`Payment status check failed (HTTP ${response.status}).`)
}

export async function createBookingEpayCheckout(bookingId: string): Promise<BookingEpayCheckout> {
  const { data, error } = await (await getSupabaseClient())
    .functions.invoke<BookingEpayCheckout>('epay-booking-checkout', {
      body: { bookingId },
    })
  if (error) throw error
  if (!data?.checkoutUrl) {
    throw new Error('ePay did not return a booking checkout URL.')
  }
  return data
}

export async function reconcileBookingEpayPayment(
  lookup: BookingEpayPaymentLookup,
): Promise<BookingEpayPaymentStatus> {
  const { data, error } = await (await getSupabaseClient())
    .functions.invoke<{ status: BookingEpayPaymentStatus }>('epay-booking-payment-status', {
      body: lookup,
    })
  if (isFunctionsHttpError(error)) throw await getBookingEpayFunctionError(error)
  if (error) throw error
  if (!data?.status) {
    throw new Error('ePay did not return the booking payment status.')
  }
  return data.status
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

export async function requestVisit(bookingId: string, requestedVisitAt: string): Promise<void> {
  await callBookingRpc('request_visit', {
    target_booking_id: bookingId,
    requested_visit_at: requestedVisitAt,
  })
}

export async function acceptVisit(bookingId: string): Promise<void> {
  await callBookingRpc('owner_accept_visit', { target_booking_id: bookingId })
}

export async function rescheduleVisit(bookingId: string, proposedVisitAt: string, reason = ''): Promise<void> {
  await callBookingRpc('owner_reschedule_visit', {
    target_booking_id: bookingId,
    proposed_visit_at: proposedVisitAt,
    reason: reason.trim(),
  })
}

export async function markOwnerAbsent(bookingId: string, reason = ''): Promise<void> {
  await callBookingRpc('owner_mark_visit_student_absent', {
    target_booking_id: bookingId,
    reason: reason.trim(),
  })
}

export async function completeVisit(bookingId: string): Promise<void> {
  await callBookingRpc('student_complete_visit', { target_booking_id: bookingId })
}

export async function extendDecisionPeriod(bookingId: string): Promise<void> {
  await callBookingRpc('student_extend_decision', { target_booking_id: bookingId })
}

export async function acknowledgeFinancials(bookingId: string): Promise<void> {
  await callBookingRpc('student_acknowledge_financials', { target_booking_id: bookingId })
}

export async function chooseAnotherBoarding(bookingId: string): Promise<number> {
  const { data, error } = await (await getSupabaseClient()).rpc('student_choose_another_boarding', {
    target_booking_id: bookingId,
  })
  if (error) throw error
  const eligibleCredit = Number(data)
  if (!Number.isFinite(eligibleCredit) || eligibleCredit < 0) {
    throw new Error('The eligible payment credit could not be confirmed.')
  }
  return eligibleCredit
}

export async function getVisibleOwnerContact(bookingId: string): Promise<Record<string, unknown>> {
  const { data, error } = await (await getSupabaseClient()).rpc('get_visible_owner_contact', {
    target_booking_id: bookingId,
  })
  if (error) throw error
  return data && typeof data === 'object' ? data as Record<string, unknown> : {}
}

export interface BookingCommissionProofReviewItem {
  booking: BookingDocument
  propertyName: string
  roomName: string
  studentName: string
  studentEmail: string
  proofUrl: string | null
}

export interface PendingBookingCommissionProofSummary {
  bookingId: string
  studentName: string
  propertyName: string
  roomName: string
}

export interface PendingBookingCommissionProofSummaryResult {
  count: number
  items: PendingBookingCommissionProofSummary[]
}

export interface BookingCommissionPaymentHistoryItem extends BookingCommissionProofReviewItem {
  id: string
  amount: number
  status: 'approved' | 'rejected'
  rejectionReason: string | null
  reviewedAt: string
  reviewedBy: string | null
}

export async function uploadBookingCommissionProof(file: File, studentId: string): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Upload a JPEG, PNG, or WebP payment screenshot.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('The payment screenshot must be 5 MB or smaller.')
  }
  const client = await getSupabaseClient()
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!user || user.id !== studentId) throw new Error('You must be signed in as this student.')

  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
  const objectPath = `${studentId}/${crypto.randomUUID()}.${extension}`
  const { error } = await client.storage.from('booking-commission-proofs').upload(objectPath, file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw error
  return objectPath
}

export async function attachBookingCommissionProof(bookingId: string, proofPath: string): Promise<void> {
  await callBookingRpc('attach_booking_commission_proof', {
    target_booking_id: bookingId,
    target_proof_path: proofPath,
  })
}

export async function removeBookingCommissionProof(proofPath: string): Promise<void> {
  const { error } = await (await getSupabaseClient())
    .storage.from('booking-commission-proofs').remove([proofPath])
  if (error) throw error
}

export async function getPendingBookingCommissionProofs(): Promise<BookingCommissionProofReviewItem[]> {
  const client = await getSupabaseClient()
  const { data: proofRows, error: proofError } = await client
    .from('booking_commission_proofs')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  if (proofError) throw proofError

  const proofs = proofRows ?? []
  if (proofs.length === 0) return []

  const bookingIds = proofs.map((proof) => proof.booking_id)
  const { data: bookingRows, error: bookingError } = await client
    .from('bookings')
    .select('*')
    .in('id', bookingIds)
  if (bookingError) throw bookingError

  const bookings = (bookingRows ?? []).map(toBooking)
  const propertyIds = [...new Set(bookings.map((booking) => booking.propertyId))]
  const roomIds = [...new Set(bookings.map((booking) => booking.roomId))]
  const names = await getBookingNames(propertyIds, roomIds)
  const proofUrls = await Promise.all(proofs.map(async (proof) => {
    const { data, error } = await client.storage
      .from('booking-commission-proofs')
      .createSignedUrl(proof.proof_path, 60 * 60)
    if (error) return null
    return data.signedUrl
  }))

  return proofs.flatMap((proof, index) => {
    const booking = bookings.find((item) => item.id === proof.booking_id)
    if (!booking) return []
    return [{
      booking,
      propertyName: names.propertyNames[booking.propertyId] || 'Boarding property',
      roomName: names.roomNames[booking.roomId] || 'Room',
      studentName: booking.studentName,
      studentEmail: booking.studentEmail,
      proofUrl: proofUrls[index],
    }]
  })
}

export async function getPendingBookingCommissionProofSummaries(): Promise<PendingBookingCommissionProofSummaryResult> {
  const client = await getSupabaseClient()
  const { data: proofRows, count, error } = await client
    .from('booking_commission_proofs')
    .select('booking_id', { count: 'exact' })
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(5)
  if (error) throw error
  if (count === null) throw new Error('The pending booking payment count was unavailable.')

  const proofs = proofRows ?? []
  if (!proofs.length) return { count, items: [] }

  const bookingIds = proofs.map((proof) => proof.booking_id)
  const { data: bookings, error: bookingsError } = await client
    .from('bookings')
    .select('id,student_name,property_id,room_id')
    .in('id', bookingIds)
  if (bookingsError) throw bookingsError

  const bookingRecords = bookings ?? []
  const names = await getBookingNames(
    [...new Set(bookingRecords.map((booking) => booking.property_id))],
    [...new Set(bookingRecords.map((booking) => booking.room_id))],
  )
  const bookingsById = new Map(bookingRecords.map((booking) => [booking.id, booking]))
  const items = proofs.map((proof) => {
    const booking = bookingsById.get(proof.booking_id)
    if (!booking) throw new Error('A pending booking payment is missing its booking details.')
    return {
      bookingId: proof.booking_id,
      studentName: booking.student_name,
      propertyName: names.propertyNames[booking.property_id] || 'Boarding property',
      roomName: names.roomNames[booking.room_id] || 'Room',
    }
  })
  return {
    count,
    items,
  }
}

export async function getBookingCommissionPaymentHistory(): Promise<BookingCommissionPaymentHistoryItem[]> {
  const client = await getSupabaseClient()
  const { data: historyRows, error: historyError } = await client
    .from('booking_commission_payment_history')
    .select('*')
    .order('reviewed_at', { ascending: false })
  if (historyError) throw historyError

  const history = historyRows ?? []
  if (history.length === 0) return []

  const bookingIds = [...new Set(history.map((record) => record.booking_id))]
  const reviewerIds = [...new Set(history.flatMap((record) => record.reviewed_by ? [record.reviewed_by] : []))]
  const [{ data: bookingRows, error: bookingError }, { data: reviewerRows, error: reviewerError }] = await Promise.all([
    client.from('bookings').select('*').in('id', bookingIds),
    reviewerIds.length
      ? client.from('profiles').select('id,full_name').in('id', reviewerIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (bookingError) throw bookingError
  if (reviewerError) throw reviewerError

  const bookings = (bookingRows ?? []).map(toBooking)
  const names = await getBookingNames(
    [...new Set(bookings.map((booking) => booking.propertyId))],
    [...new Set(bookings.map((booking) => booking.roomId))],
  )
  const reviewerNames = Object.fromEntries((reviewerRows ?? []).map((reviewer) => [reviewer.id, reviewer.full_name]))
  const proofUrls = await Promise.all(history.map(async (record) => {
    const { data, error } = await client.storage
      .from('booking-commission-proofs')
      .createSignedUrl(record.proof_path, 60 * 60)
    if (error) return null
    return data.signedUrl
  }))

  return history.flatMap((record, index) => {
    const booking = bookings.find((item) => item.id === record.booking_id)
    if (!booking) return []
    return [{
      id: record.id,
      booking,
      propertyName: names.propertyNames[booking.propertyId] || 'Boarding property',
      roomName: names.roomNames[booking.roomId] || 'Room',
      studentName: booking.studentName,
      studentEmail: booking.studentEmail,
      proofUrl: proofUrls[index],
      amount: Number(record.amount),
      status: record.status as 'approved' | 'rejected',
      rejectionReason: record.rejection_reason,
      reviewedAt: record.reviewed_at,
      reviewedBy: record.reviewed_by ? reviewerNames[record.reviewed_by] || record.reviewed_by : null,
    }]
  })
}

export async function reviewBookingCommissionProof(
  bookingId: string,
  decision: 'approve' | 'reject',
  reason = '',
): Promise<void> {
  await callBookingRpc('admin_review_booking_commission', {
    target_booking_id: bookingId,
    decision,
    reason: reason.trim() || null,
  })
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
  const [propertiesResult, publicPropertiesResult, roomsResult] = await Promise.all([
    uniquePropertyIds.length
      ? client.from('properties').select('id,property_name').in('id', uniquePropertyIds)
      : Promise.resolve({ data: [], error: null }),
    uniquePropertyIds.length
      ? client.from('public_discoverable_properties').select('id,property_name').in('id', uniquePropertyIds)
      : Promise.resolve({ data: [], error: null }),
    uniqueRoomIds.length
      ? client.from('rooms').select('id,room_name').in('id', uniqueRoomIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (propertiesResult.error) throw propertiesResult.error
  if (publicPropertiesResult.error) throw publicPropertiesResult.error
  if (roomsResult.error) throw roomsResult.error
  return {
    propertyNames: Object.fromEntries([
      ...(publicPropertiesResult.data ?? []).map((row) => [row.id, row.property_name]),
      ...(propertiesResult.data ?? []).map((row) => [row.id, row.property_name]),
    ]),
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
    channel = client.channel(`notifications:${userId}:${crypto.randomUUID()}`)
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
