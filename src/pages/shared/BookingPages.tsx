import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CalendarDays, CheckCircle2, Clock3, Mail, Phone, Star, User } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import {
  cancelAcceptedBookingByOwner,
  cancelBooking,
  confirmPaymentAndOccupancy,
  acknowledgeFinancials,
  chooseAnotherBoarding,
  attachBookingCommissionProof,
  acceptVisit,
  completeVisit,
  extendDecisionPeriod,
  getOwnerBookings,
  getBookingNames,
  getVisibleOwnerContact,
  getStudentBookings,
  markOwnerAbsent,
  rejectBooking,
  requestVisit,
  uploadBookingCommissionProof,
  removeBookingCommissionProof,
  rescheduleVisit,
  submitBookingRequest,
  subscribeToNotifications,
  getStudentBookingCredits,
} from '../../services/bookings/bookingService'
import type { BookingDocument, BookingStatus } from '../../types/booking'
import type { PropertyDocument } from '../../types/property'
import type { RoomDocument } from '../../types/room'
import { Alert, Field, LoadingRegion, PageTitle, PageTitleSkeleton, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonHeading, SkeletonParagraph, SkeletonStat, SkeletonWidget, StatusPill } from '../../components/common/UI'
import { getAppErrorMessage } from '../../utils/validation'
import { toDate } from '../../services/supabase/helpers'
import { calculateFinancialBreakdown } from '../../utils/financial'
import { getDiscoverableProperty, getAvailableRoomsForProperty } from '../../services/discovery/discoveryService'
import { bankTransferDetails } from '../../constants/bankTransfer'

function statusTone(status: BookingStatus): 'blue' | 'green' | 'red' | 'amber' | 'slate' {
  if (status === 'accepted' || status === 'completed') return 'green'
  if (status === 'rejected' || status === 'cancelled') return 'red'
  if (status === 'pending') return 'amber'
  if (status === 'expired') return 'slate'
  return 'blue'
}

function formatDate(value: string | null): string {
  if (!value) return 'Not specified'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' })
}

function getSafeExternalMapLink(value: unknown): string | null {
  return typeof value === 'string' && /^https?:\/\/\S+$/i.test(value) ? value : null
}

const todayForMoveIn = new Date().toISOString().slice(0, 10)

function visitStatusLabel(status: BookingDocument['visitStatus']): string {
  const labels: Record<NonNullable<BookingDocument['visitStatus']>, string> = {
    not_requested: 'Not requested',
    requested: 'Requested',
    accepted: 'Accepted',
    rescheduled: 'Rescheduled',
    completed: 'Completed',
    student_absent: 'Student absent',
    cancelled: 'Cancelled',
  }
  return status ? labels[status] : 'Not requested'
}

export function StudentBookingsPage() {
  const { profile } = useAuth()
  const [bookings, setBookings] = useState<BookingDocument[]>([])
  const [ownerContacts, setOwnerContacts] = useState<Record<string, Record<string, unknown>>>({})
  const [contactBookingId, setContactBookingId] = useState('')
  const [propertyNames, setPropertyNames] = useState<Record<string, string>>({})
  const [roomNames, setRoomNames] = useState<Record<string, string>>({})
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null)
  const [filter, setFilter] = useState<'all' | BookingStatus>('all')
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const studentId = profile?.uid

  const load = useCallback(async () => {
    if (!studentId) return
    setLoading(true)
    setLoadFailed(false)
    setError('')
    try {
      const items = await getStudentBookings(studentId)
      setBookings(items)
      try {
        const names = await getBookingNames(items.map((booking) => booking.propertyId), items.map((booking) => booking.roomId))
        setPropertyNames(names.propertyNames)
        setRoomNames(names.roomNames)
      } catch (issue) {
        setError(getAppErrorMessage(issue))
      }
    } catch (issue) {
      setLoadFailed(true)
      setError(getAppErrorMessage(issue))
    } finally {
      setLoading(false)
    }
  }, [studentId])

  useEffect(() => {
    void load()
  }, [load])

  async function handleCancel(booking: BookingDocument) {
    if (!window.confirm('Cancel this pending booking request?')) return
    setError('')
    setMessage('')
    try {
      await cancelBooking(booking.id!)
      setMessage('Your booking request has been cancelled.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleRequestVisit(booking: BookingDocument) {
    const value = window.prompt('Choose a visit date and time (YYYY-MM-DDTHH:mm):', '')
    if (!value) return
    setError('')
    setMessage('')
    try {
      await requestVisit(booking.id!, new Date(value).toISOString())
      setMessage('Your visit request has been submitted.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleCompleteVisit(booking: BookingDocument) {
    try {
      await completeVisit(booking.id!)
      setMessage('Your visit was completed and the 24-hour decision period has started.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleExtendDecision(booking: BookingDocument) {
    try {
      await extendDecisionPeriod(booking.id!)
      setMessage('One additional 24-hour decision period was added.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleAcknowledge(booking: BookingDocument) {
    setError('')
    setMessage('')
    try {
      await acknowledgeFinancials(booking.id!)
      setMessage('You chose to stay with this boarding. Continue arranging payment with the owner.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleChooseAnotherBoarding(booking: BookingDocument) {
    const confirmed = window.confirm(
      'Cancel this booking and look for another boarding? Approved initial booking payments and other eligible verified payments will be carried forward as credit.',
    )
    if (!confirmed) return
    setError('')
    setMessage('')
    try {
      const carriedCredit = await chooseAnotherBoarding(booking.id!)
      setMessage(carriedCredit > 0
        ? `Booking cancelled. LKR ${carriedCredit.toLocaleString('en-LK')} was carried forward as booking credit.`
        : 'Booking cancelled. No approved payment was available to carry forward as credit.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleViewContact(booking: BookingDocument) {
    if (contactBookingId === booking.id) {
      setContactBookingId('')
      return
    }
    setError('')
    try {
      const contact = await getVisibleOwnerContact(booking.id!)
      setOwnerContacts((current) => ({ ...current, [booking.id!]: contact }))
      setContactBookingId(booking.id!)
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  const filtered = useMemo(() => filter === 'all' ? bookings : bookings.filter((booking) => booking.bookingStatus === filter), [bookings, filter])

  return (
    <>
      <PageTitle eyebrow="Student workspace" title="My bookings" description="Track booking requests and view owner decisions." />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {message && <div className="mb-4"><Alert type="success">{message}</Alert></div>}
      <div className="mb-5 flex flex-wrap gap-2">
        {(['all', 'pending', 'accepted', 'rejected', 'cancelled', 'expired', 'completed'] as const).map((status) => (
          <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full px-3 py-2 text-xs font-semibold capitalize ${filter === status ? 'bg-[#242323] text-white' : 'border border-[#e8e1d8] bg-white text-slate-600'}`}>{status}</button>
        ))}
      </div>
      {loading ? (
        <LoadingRegion label="Loading bookings" className="grid gap-4">
          {[1, 2, 3].map((item) => (
            <article key={item} aria-hidden="true" className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex-1 space-y-3"><SkeletonHeading className="h-5 w-48 max-w-full" /><SkeletonBlock className="h-3 w-32 rounded-full" /></div>
                <SkeletonBlock className="h-6 w-24 rounded-full" />
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2"><SkeletonBlock className="h-16 rounded-xl" /><SkeletonBlock className="h-16 rounded-xl" /></div>
            </article>
          ))}
        </LoadingRegion>
      ) : loadFailed ? null : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><CalendarDays className="mx-auto text-slate-400" /><h2 className="mt-3 text-lg font-bold text-slate-900">No bookings found</h2><p className="mt-2 text-sm text-slate-500">Submit a booking request from an available room.</p></div>
      ) : (
        <div className="content-fade-in grid gap-4">
          {filtered.map((booking) => {
            const bookingKey = booking.id || booking.bookingId
            const expanded = expandedBookingId === bookingKey
            const paymentApproved = booking.adminApprovalStatus === 'approved' && booking.commissionProofStatus === 'approved'
            const mapLink = getSafeExternalMapLink(ownerContacts[booking.id!]?.locationLink)
            return (
            <article key={bookingKey} className="rounded-2xl border border-slate-200 bg-white p-5">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`booking-details-${bookingKey}`}
                onClick={() => setExpandedBookingId(expanded ? null : bookingKey)}
                className="flex w-full flex-wrap items-center justify-between gap-4 text-left"
              >
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900">{propertyNames[booking.propertyId] || 'Boarding'}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <StatusPill tone={statusTone(booking.bookingStatus)}>{booking.bookingStatus}</StatusPill>
                  <span className="text-right">
                    <span className="block text-xs text-slate-500">Advance rent due to owner</span>
                    <strong className="text-sm text-slate-900">{booking.studentTotalPaymentSnapshot == null ? 'Not available' : `LKR ${booking.studentTotalPaymentSnapshot.toLocaleString('en-LK')}`}</strong>
                  </span>
                  <span className="text-xs font-semibold text-[#a95636]">{expanded ? 'Hide details' : 'View details'}</span>
                </div>
              </button>
              {expanded && <div id={`booking-details-${bookingKey}`} className="mt-4 border-t border-slate-100 pt-4">
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <p className="text-slate-600">Room <strong className="ml-1 text-slate-900">{roomNames[booking.roomId] || 'Room'}</strong></p>
                <p className="flex items-center gap-2 text-slate-600"><User size={15} /> {booking.numberOfOccupants} occupant(s)</p>
                <p className="flex items-center gap-2 text-slate-600"><CalendarDays size={15} /> Move-in {formatDate(booking.moveInDate)}</p>
                <p className="flex items-center gap-2 text-slate-600"><Clock3 size={15} /> {booking.expectedDuration}</p>
                <p className="flex items-center gap-2 text-slate-600"><CalendarDays size={15} /> Requested {formatDate(toDate(booking.createdAt)?.toISOString() || null)}</p>
              </div>
              {booking.studentMessage && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{booking.studentMessage}</p>}
              {booking.monthlyRentSnapshot != null && (
                <div className="mt-4 grid gap-2 rounded-xl border border-[#eee4d8] bg-[#fff8f1] p-4 text-sm sm:grid-cols-2">
                  <p className="text-slate-600">Monthly rent <strong className="ml-1 text-slate-900">LKR {booking.monthlyRentSnapshot.toLocaleString('en-LK')}</strong></p>
                  <p className="text-slate-600">Advance period <strong className="ml-1 text-slate-900">{booking.advanceMonthsSnapshot} month(s)</strong></p>
                  <p className="text-slate-600">Gross advance rent <strong className="ml-1 text-slate-900">LKR {booking.grossAdvanceRentSnapshot?.toLocaleString('en-LK')}</strong></p>
                  <p className="text-slate-600">Initial booking payment <strong className="ml-1 text-slate-900">LKR {booking.commissionAmountSnapshot?.toLocaleString('en-LK')}</strong></p>
                  <p className="text-slate-600">Net amount payable to owner <strong className="ml-1 text-slate-900">LKR {booking.netOwnerAmountSnapshot?.toLocaleString('en-LK')}</strong></p>
                  {Boolean(booking.initialPaymentCreditAppliedSnapshot) && (
                    <>
                      <p className="text-slate-600">Credit applied to initial payment <strong className="ml-1 text-emerald-700">LKR {booking.initialPaymentCreditAppliedSnapshot?.toLocaleString('en-LK')}</strong></p>
                      <p className="text-slate-600">Initial payment due <strong className="ml-1 text-slate-900">LKR {Math.max((booking.commissionAmountSnapshot || 0) - (booking.initialPaymentCreditAppliedSnapshot || 0), 0).toLocaleString('en-LK')}</strong></p>
                    </>
                  )}
                  {Boolean(booking.bookingCreditAppliedSnapshot) && !booking.initialPaymentCreditAppliedSnapshot && <p className="text-slate-600">Credit applied to advance rent <strong className="ml-1 text-emerald-700">LKR {booking.bookingCreditAppliedSnapshot?.toLocaleString('en-LK')}</strong></p>}
                  <p className="text-slate-600">{booking.bookingCreditAppliedSnapshot && !booking.initialPaymentCreditAppliedSnapshot ? 'Advance rent due after previous credit' : 'Advance rent due to owner'} <strong className="ml-1 text-slate-900">LKR {booking.studentTotalPaymentSnapshot?.toLocaleString('en-LK')}</strong></p>
                </div>
              )}
              {booking.bookingStatus === 'accepted' && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
                  <p className="font-bold">Payment responsibility</p>
                  <p className="mt-1">
                    The initial booking payment shown above is separate from your rent payment. After the owner accepts your booking, arrange the advance rent and any other agreed payments directly with the owner. BoardMate is not responsible for payments made directly between students and owners; confirm the amount and payment details with the owner and keep your receipts.
                  </p>
                </div>
              )}
              {(booking.refundStatus !== undefined || booking.creditAmountSnapshot !== undefined) && (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
                  <p className="font-bold">Refund and boarding-change policy</p>
                  <p className="mt-1">Changing boarding during an eligible decision period carries the eligible amount forward as credit; it is not immediately refunded. Credit pays the next initial booking payment first, and any excess stays available for a later booking.</p>
                  {booking.creditAmountSnapshot && booking.creditAmountSnapshot > 0 && <p className="mt-2 font-semibold">Credit carried forward: LKR {booking.creditAmountSnapshot.toLocaleString('en-LK')}</p>}
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 p-4">
                <p className="mr-auto text-sm text-slate-600">Visit: <strong className="text-slate-900">{visitStatusLabel(booking.visitStatus)}</strong></p>
                {paymentApproved ? (
                  <button type="button" onClick={() => void handleViewContact(booking)} className={secondaryButtonClass}>View owner contact</button>
                ) : (
                  <span className="text-xs text-slate-500">Owner contact and map link unlock after administrator approval of your initial payment.</span>
                )}
                {paymentApproved && booking.visitStatus === 'not_requested' && booking.bookingStatus === 'pending' && (
                  <button type="button" onClick={() => void handleRequestVisit(booking)} className={primaryButtonClass}>Request a visit</button>
                )}
                {(booking.visitStatus === 'accepted' || booking.visitStatus === 'rescheduled') && (
                  <button type="button" onClick={() => void handleCompleteVisit(booking)} className={primaryButtonClass}>Visit completed</button>
                )}
                {booking.visitStatus === 'completed' && !booking.paymentConfirmed && booking.decisionExpiresAt && (
                  <>
                    <span className="text-xs text-slate-500">Decision deadline: {formatDate(booking.decisionExpiresAt)}</span>
                    {booking.financialAcknowledgedAt ? (
                      <span className="text-xs text-slate-600">You chose to stay with this boarding.</span>
                    ) : (
                      <>
                        {!booking.decisionExtended && <button type="button" onClick={() => void handleExtendDecision(booking)} className={secondaryButtonClass}>Extend 24 hours</button>}
                        <button type="button" onClick={() => void handleAcknowledge(booking)} className={primaryButtonClass}>Stay with this boarding</button>
                        <button type="button" onClick={() => void handleChooseAnotherBoarding(booking)} className={secondaryButtonClass}>Look for another boarding</button>
                      </>
                    )}
                  </>
                )}
              </div>
              {contactBookingId === booking.id && paymentApproved && (
                <div className="mt-3 grid gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <p className="text-slate-600">
                    Contact name
                    <strong className="mt-1 block text-slate-900">
                      {typeof ownerContacts[booking.id!]?.name === 'string' ? ownerContacts[booking.id!]!.name as string : 'Not specified'}
                    </strong>
                  </p>
                  <p className="text-slate-600">
                    Phone
                    <strong className="mt-1 block text-slate-900">
                      {typeof ownerContacts[booking.id!]?.phone === 'string' ? ownerContacts[booking.id!]!.phone as string : 'Not specified'}
                    </strong>
                  </p>
                  <p className="text-slate-600">
                    WhatsApp
                    <strong className="mt-1 block text-slate-900">
                      {typeof ownerContacts[booking.id!]?.whatsapp === 'string' ? ownerContacts[booking.id!]!.whatsapp as string : 'Not specified'}
                    </strong>
                  </p>
                  <p className="text-slate-600">
                    Property location
                    <strong className="mt-1 block text-slate-900">
                      {mapLink
                        ? <a href={mapLink} target="_blank" rel="noreferrer" className="text-[#a95636] underline">Open map</a>
                        : 'Not available'}
                    </strong>
                  </p>
                </div>
              )}
              {booking.rejectionReason && <Alert>Reason: {booking.rejectionReason}</Alert>}
              {booking.bookingStatus === 'completed' && booking.paymentConfirmed && <Alert type="success">Payment confirmed. This room is now occupied for your booking.</Alert>}
              {booking.bookingStatus === 'pending' && booking.visitStatus !== 'completed' && <div className="mt-4 flex justify-end"><button type="button" onClick={() => void handleCancel(booking)} className={secondaryButtonClass}>Cancel request</button></div>}
              {booking.bookingStatus === 'completed' && booking.paymentConfirmed && (
                <div className="mt-4 flex justify-end">
                  <Link to={`/student/properties/${booking.propertyId}#property-reviews`} className={primaryButtonClass}>
                    <Star size={16} />
                    Review property
                  </Link>
                </div>
              )}
              </div>}
            </article>
          )})}
        </div>
      )}
    </>
  )
}

export function OwnerBookingsPage() {
  const { profile } = useAuth()
  const ownerId = profile?.uid
  const [bookings, setBookings] = useState<BookingDocument[]>([])
  const [propertyNames, setPropertyNames] = useState<Record<string, string>>({})
  const [roomNames, setRoomNames] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<'all' | 'new' | 'pending' | 'accepted' | 'history'>('all')
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [rescheduleBookingId, setRescheduleBookingId] = useState('')
  const [rescheduleDateTime, setRescheduleDateTime] = useState('')
  const [rescheduleReason, setRescheduleReason] = useState('')

  const load = useCallback(async () => {
    if (!ownerId) return
    setLoading(true)
    setLoadFailed(false)
    setError('')
    try {
      const items = await getOwnerBookings(ownerId)
      setBookings(items)
      try {
        const names = await getBookingNames(items.map((booking) => booking.propertyId), items.map((booking) => booking.roomId))
        setPropertyNames(names.propertyNames)
        setRoomNames(names.roomNames)
      } catch (issue) {
        setError(getAppErrorMessage(issue))
      }
    } catch (issue) {
      setLoadFailed(true)
      setError(getAppErrorMessage(issue))
    } finally {
      setLoading(false)
    }
  }, [ownerId])

  useEffect(() => {
    if (!ownerId) return
    void load()
    return subscribeToNotifications(ownerId, (notifications) => {
      if (notifications.some((notification) => notification.type === 'booking_request')) {
        void load()
      }
    }, setError)
  }, [load, ownerId])

  async function handleAccept(booking: BookingDocument) {
    try {
      await acceptVisit(booking.id!)
      setMessage('The visit request has been accepted.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleReject(booking: BookingDocument) {
    if (!window.confirm('Reject this booking request?')) return
    const reason = window.prompt('Optional rejection reason:', '') || ''
    try {
      await rejectBooking(booking.id!, reason)
      setMessage('The booking has been rejected.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleConfirmPayment(booking: BookingDocument) {
    try {
      await confirmPaymentAndOccupancy(booking.id!)
      setMessage('Payment confirmed. The room occupancy has been updated.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleRescheduleVisit(booking: BookingDocument) {
    if (!rescheduleDateTime) {
      setError('Choose a new visit date and time.')
      return
    }
    const proposed = new Date(rescheduleDateTime)
    if (Number.isNaN(proposed.getTime()) || proposed <= new Date()) {
      setError('Choose a future visit date and time.')
      return
    }
    setError('')
    try {
      await rescheduleVisit(booking.id!, proposed.toISOString(), rescheduleReason)
      setMessage('The visit was rescheduled.')
      setRescheduleBookingId('')
      setRescheduleDateTime('')
      setRescheduleReason('')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleStudentAbsent(booking: BookingDocument) {
    const reason = window.prompt('Report student absence and add an optional reason:', '') || ''
    try {
      await markOwnerAbsent(booking.id!, reason)
      setMessage('Student absence was reported. The decision countdown is paused.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  async function handleCancelAccepted(booking: BookingDocument) {
    if (!window.confirm('Cancel this accepted booking because payment was not made?')) return
    const reason = window.prompt('Optional cancellation reason:', '') || ''
    try {
      await cancelAcceptedBookingByOwner(booking.id!, reason)
      setMessage('The unpaid accepted booking was cancelled.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  const filtered = useMemo(() => {
    if (filter === 'all') return bookings
    if (filter === 'new' || filter === 'pending') return bookings.filter((booking) => booking.bookingStatus === 'pending')
    if (filter === 'accepted') return bookings.filter((booking) => booking.bookingStatus === 'accepted')
    return bookings.filter((booking) => ['rejected', 'cancelled', 'expired', 'completed'].includes(booking.bookingStatus))
  }, [bookings, filter])

  const counts = useMemo(() => ({
    total: bookings.length,
    pending: bookings.filter((booking) => booking.bookingStatus === 'pending').length,
    accepted: bookings.filter((booking) => booking.bookingStatus === 'accepted').length,
    rejected: bookings.filter((booking) => booking.bookingStatus === 'rejected').length,
    cancelled: bookings.filter((booking) => booking.bookingStatus === 'cancelled').length,
    completed: bookings.filter((booking) => booking.bookingStatus === 'completed').length,
  }), [bookings])

  return (
    <>
      <PageTitle eyebrow="Owner workspace" title="Booking management" description="Review student requests and manage confirmed bookings." />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {message && <div className="mb-4"><Alert type="success">{message}</Alert></div>}
      {loading ? (
        <LoadingRegion label="Loading booking statistics" className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((item) => <SkeletonStat key={item} />)}
        </LoadingRegion>
      ) : loadFailed ? null : (
        <div className="content-fade-in mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[['Total', counts.total], ['Pending', counts.pending], ['Accepted', counts.accepted], ['Rejected', counts.rejected], ['Cancelled', counts.cancelled], ['Completed', counts.completed]].map(([label, count]) => (
            <div key={String(label)} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{count}</p></div>
          ))}
        </div>
      )}
      <div className="mb-5 flex flex-wrap gap-2">
        {(['all', 'new', 'pending', 'accepted', 'history'] as const).map((status) => (
          <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full px-3 py-2 text-xs font-semibold capitalize ${filter === status ? 'bg-[#242323] text-white' : 'border border-[#e8e1d8] bg-white text-slate-600'}`}>{status}</button>
        ))}
      </div>
      {loading ? (
        <LoadingRegion label="Loading booking requests" className="grid gap-4">
          {[1, 2, 3].map((item) => (
            <article key={item} aria-hidden="true" className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3"><div className="flex-1 space-y-3"><SkeletonBlock className="h-3 w-36 rounded-full" /><SkeletonHeading className="h-5 w-48 max-w-full" /></div><SkeletonBlock className="h-6 w-24 rounded-full" /></div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((field) => <SkeletonBlock key={field} className="h-4 w-full rounded-full" />)}</div>
              <SkeletonParagraph lines={2} className="mt-4" />
            </article>
          ))}
        </LoadingRegion>
      ) : loadFailed ? null : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><CalendarDays className="mx-auto text-slate-400" /><h2 className="mt-3 text-lg font-bold text-slate-900">No booking requests found</h2></div>
      ) : (
        <div className="content-fade-in grid gap-4">
          {filtered.map((booking) => (
            <article key={booking.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs font-bold uppercase tracking-widest text-[#a95636]">{propertyNames[booking.propertyId] || 'Property'}</p><h2 className="mt-1 text-lg font-bold text-slate-900">{roomNames[booking.roomId] || 'Room'}</h2></div>
                <StatusPill tone={statusTone(booking.bookingStatus)}>{booking.bookingStatus}</StatusPill>
              </div>
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <p className="flex items-center gap-2 text-slate-600"><User size={15} /> {booking.studentName}</p>
                <p className="flex items-center gap-2 text-slate-600"><Mail size={15} /> {booking.studentEmail}</p>
                <p className="flex items-center gap-2 text-slate-600"><Phone size={15} /> {booking.studentPhone}</p>
                <p className="flex items-center gap-2 text-slate-600"><CalendarDays size={15} /> Move-in {formatDate(booking.moveInDate)}</p>
                <p className="flex items-center gap-2 text-slate-600"><CalendarDays size={15} /> Visit {formatDate(booking.visitScheduledAt || null)}</p>
                <p className="flex items-center gap-2 text-slate-600"><User size={15} /> {booking.numberOfOccupants} occupant(s)</p>
                <p className="flex items-center gap-2 text-slate-600"><Clock3 size={15} /> {booking.expectedDuration}</p>
                <p className="flex items-center gap-2 text-slate-600"><CalendarDays size={15} /> Requested {formatDate(toDate(booking.createdAt)?.toISOString() || null)}</p>
              </div>
              {booking.studentMessage && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{booking.studentMessage}</p>}
              {booking.rejectionReason && <div className="mt-3"><Alert>Reason: {booking.rejectionReason}</Alert></div>}
              {booking.bookingStatus === 'pending' && (
                <div className="mt-4 flex flex-wrap justify-end gap-3">
                  <button type="button" onClick={() => void handleReject(booking)} className={secondaryButtonClass}>Reject</button>
                  {booking.visitStatus === 'requested' && <button type="button" onClick={() => void handleAccept(booking)} className={primaryButtonClass}><CheckCircle2 size={16} /> Accept visit</button>}
                  {['requested', 'accepted', 'rescheduled'].includes(booking.visitStatus || '') && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('')
                        setRescheduleBookingId((current) => current === booking.id ? '' : (booking.id || ''))
                        setRescheduleDateTime(booking.visitScheduledAt ? new Date(booking.visitScheduledAt).toISOString().slice(0, 16) : '')
                        setRescheduleReason('')
                      }}
                      className={secondaryButtonClass}
                    >
                      Reschedule visit
                    </button>
                  )}
                  {['accepted', 'rescheduled'].includes(booking.visitStatus || '') && <button type="button" onClick={() => void handleStudentAbsent(booking)} className={secondaryButtonClass}>Report student absent</button>}
                </div>
              )}
              {rescheduleBookingId === booking.id && (
                <div className="mt-4 grid gap-4 rounded-xl border border-[#ead1bf] bg-[#fff8f1] p-4 sm:grid-cols-[minmax(220px,1fr)_minmax(220px,1fr)_auto] sm:items-end">
                  <div className="grid gap-1.5">
                    <label htmlFor={`reschedule-date-${booking.id}`} className="text-sm font-semibold text-slate-700">New visiting date and time</label>
                    <input
                      id={`reschedule-date-${booking.id}`}
                      type="datetime-local"
                      value={rescheduleDateTime}
                      min={new Date(Date.now() + 60 * 1000).toISOString().slice(0, 16)}
                      onChange={(event) => setRescheduleDateTime(event.target.value)}
                      className="h-11 rounded-lg border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#d36a45]"
                    />
                  </div>
                  <div className="grid gap-1.5">
                    <label htmlFor={`reschedule-reason-${booking.id}`} className="text-sm font-semibold text-slate-700">Reschedule reason</label>
                    <input
                      id={`reschedule-reason-${booking.id}`}
                      type="text"
                      value={rescheduleReason}
                      maxLength={1000}
                      onChange={(event) => setRescheduleReason(event.target.value)}
                      placeholder="Optional reason"
                      className="h-11 rounded-lg border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#d36a45]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => {
                      setRescheduleBookingId('')
                      setRescheduleDateTime('')
                      setRescheduleReason('')
                      setError('')
                    }} className={secondaryButtonClass}>Cancel</button>
                    <button type="button" onClick={() => void handleRescheduleVisit(booking)} className={primaryButtonClass}>Save date</button>
                  </div>
                </div>
              )}
              {booking.bookingStatus === 'accepted' && (
                <div className="mt-4 flex flex-wrap justify-end gap-3">
                  <button type="button" onClick={() => void handleCancelAccepted(booking)} className={secondaryButtonClass}>Cancel — payment not made</button>
                  <button type="button" onClick={() => void handleConfirmPayment(booking)} className={primaryButtonClass}><CheckCircle2 size={16} /> {booking.paymentConfirmed ? 'Finalize as completed' : 'Payment made — confirm occupied'}</button>
                </div>
              )}
              {booking.bookingStatus === 'completed' && booking.paymentConfirmed && <div className="mt-4"><Alert type="success">Payment confirmed and room occupancy updated.</Alert></div>}
            </article>
          ))}
        </div>
      )}
    </>
  )
}

export function BookingRequestForm({
  property,
  room,
  onClose,
  onSubmitted,
}: {
  property: PropertyDocument
  room: RoomDocument
  onClose: () => void
  onSubmitted: () => void
}) {
  const { profile } = useAuth()
  const [studentPhone, setStudentPhone] = useState(profile?.phoneNumber || '')
  const [moveInDate, setMoveInDate] = useState('')
  const [visitDateTime, setVisitDateTime] = useState('')
  const [paymentProof, setPaymentProof] = useState<File | null>(null)
  const [expectedDuration, setExpectedDuration] = useState('')
  const [numberOfOccupants, setNumberOfOccupants] = useState(1)
  const [studentMessage, setStudentMessage] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [refundPolicyAcknowledged, setRefundPolicyAcknowledged] = useState(false)
  const [creditBalance, setCreditBalance] = useState(0)
  const [busy, setBusy] = useState(false)
  const [creditLoading, setCreditLoading] = useState(true)
  const [error, setError] = useState('')
  const breakdown = calculateFinancialBreakdown({
    monthlyRent: room.monthlyPrice,
    advanceMonths: room.advanceMonthsRequired,
  })
  const creditApplied = Math.min(creditBalance, breakdown.commissionAmount)
  const initialPaymentDue = breakdown.commissionAmount - creditApplied

  useEffect(() => {
    let active = true
    if (!profile?.uid) return
    void getStudentBookingCredits(profile.uid)
      .then(({ balance }) => {
        if (active) setCreditBalance(balance)
      })
      .catch((issue: unknown) => {
        if (active) setError(getAppErrorMessage(issue))
      })
      .finally(() => {
        if (active) setCreditLoading(false)
      })
    return () => {
      active = false
    }
  }, [profile?.uid])

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!moveInDate || !visitDateTime || !expectedDuration.trim()) return setError('Complete the move-in date, visiting date and expected duration.')
    if (!studentPhone.trim()) return setError('A student phone number is required.')
    if (numberOfOccupants < 1 || numberOfOccupants > room.availableSpaces) return setError(`The room has ${room.availableSpaces} available space(s).`)
    if (initialPaymentDue > 0 && !paymentProof) return setError('Upload a payment slip screenshot for the initial payment amount due after credit.')
    if (!confirmed) return setError('Confirm the booking summary before submitting.')
    if (!refundPolicyAcknowledged) return setError('Acknowledge the boarding change and refund policy before submitting.')
    setBusy(true)
    try {
      const result = await submitBookingRequest({
        propertyId: property.id!,
        roomId: room.id!,
        studentPhone,
        moveInDate,
        expectedDuration,
        numberOfOccupants,
        studentMessage,
        expectedInitialPaymentDue: initialPaymentDue,
      })
      let proofPath = ''
      try {
        if (initialPaymentDue > 0 && paymentProof) {
          proofPath = await uploadBookingCommissionProof(paymentProof, profile!.uid)
          await attachBookingCommissionProof(result.bookingId, proofPath)
        }
        await requestVisit(result.bookingId, new Date(visitDateTime).toISOString())
      } catch (issue) {
        if (proofPath) await removeBookingCommissionProof(proofPath).catch(() => undefined)
        throw issue
      }
      onSubmitted()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle eyebrow="Student booking" title={`Request ${room.roomName}`} description={`${property.propertyName} · Complete the visit and initial payment details.`} />
        <form onSubmit={submitRequest} className="grid gap-5 p-5 sm:p-6">
          {error && <Alert>{error}</Alert>}
          <div className="rounded-2xl border-2 border-[#e6c6b3] bg-[#fff8f1] p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-[#a95636]">Initial booking payment</p>
            <p className="mt-2 text-3xl font-bold text-[#a95636]">
              LKR {initialPaymentDue.toLocaleString('en-LK')}
            </p>
            <p className="mt-2 text-sm leading-6 text-slate-700">
              {creditApplied > 0
                ? `Your booking credit covers LKR ${creditApplied.toLocaleString('en-LK')} of the initial payment. ${initialPaymentDue > 0 ? 'Pay the remaining amount and upload the receipt for administrator review.' : 'Your credit covers the full initial payment.'}`
                : 'Pay this initial payment and upload the receipt for administrator review.'}
            </p>
          </div>
          <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Property</span><strong className="text-slate-900">{property.propertyName}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Room</span><strong className="text-slate-900">{room.roomName}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Monthly rent</span><strong className="text-slate-900">LKR {room.monthlyPrice.toLocaleString('en-LK')}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Advance period</span><strong className="text-slate-900">{breakdown.advanceMonths} month(s)</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Gross advance rent</span><strong className="text-slate-900">LKR {breakdown.grossAdvanceRent.toLocaleString('en-LK')}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Initial booking payment</span><strong className="text-slate-900">LKR {breakdown.commissionAmount.toLocaleString('en-LK')}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Net amount payable to owner</span><strong className="text-slate-900">LKR {breakdown.netOwnerAmount.toLocaleString('en-LK')}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Available booking credit</span><strong className="text-emerald-700">{creditLoading ? <><span role="status" className="sr-only">Loading booking credit</span><span aria-hidden="true" className="skeleton-shimmer inline-block h-4 w-24 rounded-full align-middle" /></> : `LKR ${creditBalance.toLocaleString('en-LK')}`}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Credit applied to initial payment</span><strong className="text-emerald-700">LKR {creditApplied.toLocaleString('en-LK')}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Initial payment due</span><strong className="text-slate-900">LKR {initialPaymentDue.toLocaleString('en-LK')}</strong></p>
            <p className="text-sm text-slate-600"><span className="block text-xs text-slate-500">Advance rent due to owner</span><strong className="text-slate-900">LKR {breakdown.grossAdvanceRent.toLocaleString('en-LK')}</strong></p>
          </div>
          {initialPaymentDue > 0 ? <section className="rounded-xl border border-[#ead1bf] bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">Bank transfer details</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              Transfer the remaining initial booking payment of <strong>LKR {initialPaymentDue.toLocaleString('en-LK')}</strong> to this account, then upload your payment slip below. Pay the advance rent separately and directly to the owner after the booking is approved.
            </p>
            <p className="mt-2 text-sm text-slate-700">For the transfer reference, enter the property name: <strong>{property.propertyName}</strong>.</p>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Bank</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.bank}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Account name</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.accountName}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Account number</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.accountNumber}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-slate-500">Branch</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.branch}</dd></div>
              <div className="flex justify-between gap-4 border-t border-slate-100 pt-2 sm:col-span-2"><dt className="text-slate-500">Transfer reference</dt><dd className="text-right font-semibold text-slate-800">{property.propertyName}</dd></div>
            </dl>
          </section> : (
            <Alert type="success">Your available booking credit covers this initial payment in full. No new transfer is needed for the initial payment.</Alert>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Student name" value={profile?.fullName || ''} disabled />
            <Field label="Student email" value={profile?.email || ''} disabled />
            <Field label="Student phone number" value={studentPhone} onChange={(event) => setStudentPhone(event.target.value)} required />
            <Field label="Preferred move-in date" type="date" value={moveInDate} min={todayForMoveIn} onChange={(event) => setMoveInDate(event.target.value)} required />
            <Field label="Preferred visiting date and time" type="datetime-local" value={visitDateTime} min={new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16)} onChange={(event) => setVisitDateTime(event.target.value)} required />
            <div className="grid gap-1.5">
              <label htmlFor="expected-duration" className="text-sm font-semibold text-slate-700">Expected duration</label>
              <select
                id="expected-duration"
                value={expectedDuration}
                onChange={(event) => setExpectedDuration(event.target.value)}
                required
                className="h-11 w-full rounded-lg border border-[#e8e1d8] bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15"
              >
                <option value="">Select expected duration</option>
                {[1, 3, 6, 9, 12, 18, 24].map((months) => (
                  <option key={months} value={`${months} month${months === 1 ? '' : 's'}`}>
                    {months} month{months === 1 ? '' : 's'}
                  </option>
                ))}
              </select>
            </div>
            <Field label="Number of occupants" type="number" min="1" max={room.availableSpaces} value={numberOfOccupants} onChange={(event) => setNumberOfOccupants(Number(event.target.value))} required />
          </div>
          {initialPaymentDue > 0 && <div className="grid gap-1.5">
            <label htmlFor="booking-payment-proof" className="text-sm font-semibold text-slate-700">Payment slip photo</label>
            <input
              id="booking-payment-proof"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setPaymentProof(event.target.files?.[0] ?? null)}
              required={initialPaymentDue > 0}
              className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"
            />
            <p className="text-xs text-slate-500">Upload a clear JPEG, PNG, or WebP image up to 5 MB. It will be reviewed by the administrator.</p>
          </div>}
          <label className="grid gap-1.5 text-sm font-semibold text-slate-700">Additional message<textarea value={studentMessage} onChange={(event) => setStudentMessage(event.target.value)} className="min-h-[110px] rounded-lg border border-[#e8e1d8] px-3.5 py-3 text-sm font-normal outline-none focus:border-[#d36a45]" maxLength={1000} placeholder="Tell the owner about your accommodation needs." /></label>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-sm font-bold text-amber-950">Boarding change and refund policy</p>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-amber-950">
              <li>If you change to another boarding during the eligible decision period, no immediate refund is issued. The eligible amount is carried forward as a booking credit.</li>
              <li>Existing credit automatically covers the next initial booking payment. If the credit does not cover it fully, you pay only the difference.</li>
              <li>If your credit exceeds the next initial payment, the unused balance remains in your credits for a later booking.</li>
              <li>Credits include the approved initial booking payment and other eligible verified payments. Each payment is counted once.</li>
            </ul>
            <label className="mt-4 flex items-start gap-2 text-sm font-semibold text-amber-950">
              <input type="checkbox" checked={refundPolicyAcknowledged} onChange={(event) => setRefundPolicyAcknowledged(event.target.checked)} className="mt-0.5 size-4 accent-[#c85d3b]" />
              I understand that changing boarding may carry forward eligible payment as credit and that refunds require an eligible and successful final booking arrangement.
            </label>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-900">Confirm booking summary</p>
            <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
              <span>{property.propertyName}</span><span>{room.roomName}</span>
              <span>{room.availableSpaces} available space(s)</span><span>{numberOfOccupants} occupant(s)</span>
              <span>Move-in: {moveInDate || 'Not selected'}</span><span>Visiting: {visitDateTime ? new Date(visitDateTime).toLocaleString('en-LK') : 'Not selected'}</span>
            </div>
            <label className="mt-4 flex items-start gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5" /> I confirm the selected move-in and visiting details and acknowledge the payment summary.</label>
          </div>
          <div className="flex justify-end gap-3"><button type="button" onClick={onClose} className={secondaryButtonClass}>Cancel</button><button type="submit" className={primaryButtonClass} disabled={busy}>{busy ? 'Submitting…' : 'Submit booking request'}</button></div>
        </form>
    </div>
  )
}

export function BookingRequestPage() {
  const { propertyId, roomId } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [property, setProperty] = useState<PropertyDocument | null>(null)
  const [room, setRoom] = useState<RoomDocument | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!propertyId || !roomId) {
      setError('Invalid booking request link.')
      setLoading(false)
      return
    }
    void Promise.all([
      getDiscoverableProperty(propertyId),
      getAvailableRoomsForProperty(propertyId),
    ])
      .then(([propertyItem, rooms]) => {
        setProperty(propertyItem)
        setRoom(rooms.find((item) => item.id === roomId) ?? null)
        if (!propertyItem) setError('This property is not available.')
        else if (!rooms.some((item) => item.id === roomId)) setError('This room is not available.')
      })
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setLoading(false))
  }, [propertyId, roomId])

  if (!profile) return <Alert>Your student profile could not be loaded.</Alert>
  if (loading) {
    return (
      <LoadingRegion label="Loading booking details" className="space-y-5">
        <PageTitleSkeleton />
        <div className="mx-auto max-w-3xl"><SkeletonWidget rows={4} /></div>
        <div className="mx-auto max-w-3xl"><SkeletonBlock className="h-11 w-full rounded-xl" /></div>
      </LoadingRegion>
    )
  }
  if (error) return <Alert>{error}</Alert>
  if (!property || !room) return <Alert>This booking option is no longer available.</Alert>

  return (
    <BookingRequestForm
      property={property}
      room={room}
      onClose={() => navigate(`/student/properties/${propertyId}`)}
      onSubmitted={() => navigate('/student/bookings')}
    />
  )
}
