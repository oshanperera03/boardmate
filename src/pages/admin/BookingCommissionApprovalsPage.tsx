import { useEffect, useState } from 'react'
import { CheckCircle2, Clock3, XCircle } from 'lucide-react'
import { Alert, PageTitle, primaryButtonClass, secondaryButtonClass, Spinner, StatusPill } from '../../components/common/UI'
import {
  getPendingBookingCommissionProofs,
  reviewBookingCommissionProof,
  type BookingCommissionProofReviewItem,
} from '../../services/bookings/bookingService'
import { getAppErrorMessage } from '../../utils/validation'

export function BookingCommissionApprovalsPage() {
  const [requests, setRequests] = useState<BookingCommissionProofReviewItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      setRequests(await getPendingBookingCommissionProofs())
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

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
        description="Review student payment slips. Approval makes the booking visible to the owner."
      />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {message && <div className="mb-5"><Alert type="success">{message}</Alert></div>}
      {loading ? <Spinner label="Loading booking payment requests" /> : requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Clock3 className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-4 text-lg font-bold text-slate-900">No booking payment proofs awaiting review</h2>
        </div>
      ) : (
        <div className="grid gap-4">
          {requests.map((request) => (
            <article key={request.booking.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-blue-700">{request.propertyName}</p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{request.roomName}</h2>
                  <p className="mt-1 text-sm text-slate-500">{request.studentName}{request.studentEmail ? ` · ${request.studentEmail}` : ''}</p>
                </div>
                <StatusPill tone="amber"><Clock3 className="mr-1 inline" size={14} /> Pending review</StatusPill>
              </div>
              <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-3">
                <p><span className="text-slate-500">Referral payment</span><br /><strong>LKR {request.booking.commissionAmountSnapshot?.toLocaleString('en-LK') || '0'}</strong></p>
                <p><span className="text-slate-500">Preferred visit</span><br /><strong>{request.booking.visitScheduledAt ? new Date(request.booking.visitScheduledAt).toLocaleString('en-LK') : 'Not selected'}</strong></p>
                <p><span className="text-slate-500">Booking reference</span><br /><strong className="break-all">{request.booking.id}</strong></p>
              </div>
              {request.proofUrl ? (
                <a href={request.proofUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block">
                  <img src={request.proofUrl} alt={`Payment proof for ${request.studentName}`} className="max-h-80 rounded-lg border border-slate-200 object-contain" />
                  <span className="mt-2 block text-sm font-semibold text-[#183b63]">Open full payment slip</span>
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
        </div>
      )}
    </>
  )
}
