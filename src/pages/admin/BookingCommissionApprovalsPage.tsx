import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ChevronDown, Clock3, XCircle } from 'lucide-react'
import { Alert, ContentFadeIn, LoadingRegion, PageTitle, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonHeading, SkeletonParagraph, StatusPill } from '../../components/common/UI'
import { useAuth } from '../../contexts/AuthContext'
import {
  getBookingCommissionPaymentHistory,
  getPendingBookingCommissionProofs,
  reviewBookingCommissionProof,
  subscribeToNotifications,
  type BookingCommissionPaymentHistoryItem,
  type BookingCommissionProofReviewItem,
} from '../../services/bookings/bookingService'
import { getAppErrorMessage } from '../../utils/validation'

export function BookingCommissionApprovalsPage() {
  const { profile } = useAuth()
  const [requests, setRequests] = useState<BookingCommissionProofReviewItem[]>([])
  const [history, setHistory] = useState<BookingCommissionPaymentHistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      const [pendingRequests, reviewedPayments] = await Promise.all([
        getPendingBookingCommissionProofs(),
        getBookingCommissionPaymentHistory(),
      ])
      setRequests(pendingRequests)
      setHistory(reviewedPayments)
      setError('')
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    if (!profile?.uid) return
    return subscribeToNotifications(profile.uid, (notifications) => {
      if (notifications.some((notification) => notification.type === 'booking_commission_proof')) {
        void load()
      }
    }, setError)
  }, [load, profile?.uid])

  async function review(bookingId: string, decision: 'approve' | 'reject') {
    let reason = ''
    if (decision === 'reject') {
      reason = window.prompt('Reason for rejecting this payment proof:', '')?.trim() || ''
      if (!reason) return
    }
    setBusyId(bookingId)
    setError('')
    setMessage('')
    try {
      await reviewBookingCommissionProof(bookingId, decision, reason)
      setMessage(decision === 'approve'
        ? 'Payment proof approved. The booking is now visible to the owner.'
        : 'Payment proof rejected.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Administrator workspace"
        title="Booking payment approvals"
        description="Review student payment slips and keep a record of approved and rejected payments."
      />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {message && <div className="mb-5"><Alert type="success">{message}</Alert></div>}
      {loading ? (
        <LoadingRegion label="Loading booking payment records" className="space-y-8">
          {[1, 2].map((section) => (
            <section key={section} aria-hidden="true">
              <SkeletonHeading className="mb-4 h-6 w-56" />
              {[1, 2].map((item) => (
                <article key={item} className="mb-4 rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-3"><div className="flex-1 space-y-3"><SkeletonBlock className="h-3 w-36 rounded-full" /><SkeletonHeading className="h-5 w-48 max-w-full" /><SkeletonBlock className="h-3 w-56 max-w-full rounded-full" /></div><SkeletonBlock className="h-6 w-28 rounded-full" /></div>
                  <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3">{[1, 2, 3].map((field) => <SkeletonBlock key={field} className="h-10 rounded-lg" />)}</div>
                  <SkeletonBlock className="mt-4 h-40 w-full max-w-sm rounded-lg" />
                  <SkeletonParagraph lines={1} className="mt-4" />
                </article>
              ))}
            </section>
          ))}
        </LoadingRegion>
      ) : error && requests.length === 0 && history.length === 0 ? null : (
        <ContentFadeIn className="space-y-8">
          <section>
            <h2 className="mb-4 text-lg font-bold text-slate-900">Awaiting review</h2>
            {requests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <Clock3 className="mx-auto text-slate-400" size={28} />
                <p className="mt-3 font-semibold text-slate-800">No booking payment proofs awaiting review</p>
              </div>
            ) : (
              <ContentFadeIn className="grid gap-4">
                {requests.map((request) => (
                  <article key={request.booking.id} className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[#a95636]">{request.propertyName}</p>
                        <h3 className="mt-1 text-lg font-bold text-slate-900">{request.roomName}</h3>
                        <p className="mt-1 text-sm text-slate-500">{request.studentName}{request.studentEmail ? ` · ${request.studentEmail}` : ''}</p>
                      </div>
                      <StatusPill tone="amber"><Clock3 className="mr-1 inline" size={14} /> Pending review</StatusPill>
                    </div>
                    <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-3">
                      <p><span className="text-slate-500">Initial payment due after credit</span><br /><strong>LKR {Math.max((request.booking.commissionAmountSnapshot || 0) - (request.booking.initialPaymentCreditAppliedSnapshot || 0), 0).toLocaleString('en-LK')}</strong></p>
                      <p><span className="text-slate-500">Preferred visit</span><br /><strong>{request.booking.visitScheduledAt ? new Date(request.booking.visitScheduledAt).toLocaleString('en-LK') : 'Not selected'}</strong></p>
                      <p><span className="text-slate-500">Booking reference</span><br /><strong className="break-all">{request.booking.id}</strong></p>
                    </div>
                    {request.proofUrl ? (
                      <a href={request.proofUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block">
                        <img src={request.proofUrl} alt={`Payment proof for ${request.studentName}`} className="max-h-80 rounded-lg border border-slate-200 object-contain" />
                        <span className="mt-2 block text-sm font-semibold text-[#a95636]">Open full payment slip</span>
                      </a>
                    ) : (
                      <div className="mt-4"><Alert>The payment slip is unavailable.</Alert></div>
                    )}
                    <div className="mt-4 flex flex-wrap justify-end gap-3">
                      <button type="button" onClick={() => void review(request.booking.id!, 'reject')} disabled={busyId === request.booking.id} className={secondaryButtonClass}>
                        <XCircle size={16} /> Reject
                      </button>
                      <button type="button" onClick={() => void review(request.booking.id!, 'approve')} disabled={busyId === request.booking.id} className={primaryButtonClass}>
                        <CheckCircle2 size={16} /> {busyId === request.booking.id ? 'Reviewing…' : 'Approve payment'}
                      </button>
                    </div>
                  </article>
                ))}
              </ContentFadeIn>
            )}
          </section>

          <section>
            <h2 className="mb-4 text-lg font-bold text-slate-900">Reviewed payment history</h2>
            {history.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="font-semibold text-slate-800">No reviewed payments recorded yet</p>
                <p className="mt-1 text-sm text-slate-500">Approved and rejected payment proofs will appear here.</p>
              </div>
            ) : (
              <div className="grid gap-4">
                {history.map((payment) => (
                  <details key={payment.id} className="group rounded-xl border border-slate-200 bg-white">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
                      <span className="font-semibold text-slate-900">{payment.studentName}</span>
                      <span className="flex items-center gap-3">
                        <strong className="text-sm text-slate-800">LKR {payment.amount.toLocaleString('en-LK')}</strong>
                        <StatusPill tone={payment.status === 'approved' ? 'green' : 'red'}>
                          {payment.status === 'approved' ? 'Approved' : 'Rejected'}
                        </StatusPill>
                        <ChevronDown size={16} className="text-slate-400 transition-transform group-open:rotate-180" />
                      </span>
                    </summary>
                    <div className="border-t border-slate-100 px-4 py-4">
                      <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                        <p><span className="text-slate-500">Property</span><br /><strong>{payment.propertyName}</strong></p>
                        <p><span className="text-slate-500">Room</span><br /><strong>{payment.roomName}</strong></p>
                        <p><span className="text-slate-500">Student email</span><br /><strong>{payment.studentEmail || 'Not provided'}</strong></p>
                        <p><span className="text-slate-500">Reviewed</span><br /><strong>{new Date(payment.reviewedAt).toLocaleString('en-LK')}</strong></p>
                        <p><span className="text-slate-500">Reviewed by</span><br /><strong>{payment.reviewedBy || 'Administrator'}</strong></p>
                        <p><span className="text-slate-500">Booking reference</span><br /><strong className="break-all">{payment.booking.id}</strong></p>
                      </div>
                      {payment.rejectionReason && (
                        <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">
                          <strong>Rejection reason:</strong> {payment.rejectionReason}
                        </p>
                      )}
                      {payment.proofUrl ? (
                        <a href={payment.proofUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#a95636]">
                          View payment slip
                        </a>
                      ) : (
                        <p className="mt-4 text-sm text-slate-500">Payment slip unavailable.</p>
                      )}
                    </div>
                  </details>
                ))}
              </div>
            )}
          </section>
        </ContentFadeIn>
      )}
    </>
  )
}
