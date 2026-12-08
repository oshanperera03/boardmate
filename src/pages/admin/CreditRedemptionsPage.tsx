import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Clock3, XCircle } from 'lucide-react'
import { Alert, ContentFadeIn, LoadingRegion, PageTitle, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonHeading, StatusPill } from '../../components/common/UI'
import { useAuth } from '../../contexts/AuthContext'
import {
  getPendingCreditRedemptions,
  reviewCreditRedemptionRequest,
  subscribeToNotifications,
  type CreditRedemptionReviewItem,
} from '../../services/bookings/bookingService'
import { getAppErrorMessage } from '../../utils/validation'

function formatAmount(amount: number): string {
  return `LKR ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function CreditRedemptionsPage() {
  const { profile } = useAuth()
  const [requests, setRequests] = useState<CreditRedemptionReviewItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    try {
      setRequests(await getPendingCreditRedemptions())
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
      if (notifications.some((notification) => notification.type === 'booking_credit_redemption')) {
        void load()
      }
    }, setError)
  }, [load, profile?.uid])

  async function review(requestId: string, decision: 'paid' | 'reject') {
    let reason = ''
    if (decision === 'paid' && !window.confirm('Confirm that the bank transfer has been sent before marking this request paid.')) return
    if (decision === 'reject') {
      reason = window.prompt('Reason for rejecting this redemption request:', '')?.trim() || ''
      if (!reason) return
    }

    setBusyId(requestId)
    setError('')
    setMessage('')
    try {
      await reviewCreditRedemptionRequest(requestId, decision, reason)
      setMessage(decision === 'paid'
        ? 'Redemption marked as paid.'
        : 'Redemption request rejected and its credit returned to the student.')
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
        title="Credit redemptions"
        description="Review student bank payout requests. Mark a request paid only after the bank transfer has been sent."
      />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {message && <div className="mb-5"><Alert type="success">{message}</Alert></div>}
      {loading ? (
        <LoadingRegion label="Loading credit redemption requests" className="grid gap-4">
          {[1, 2, 3].map((item) => (
            <article key={item} aria-hidden="true" className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-3"><div className="flex-1 space-y-3"><SkeletonBlock className="h-3 w-40 rounded-full" /><SkeletonHeading className="h-5 w-48 max-w-full" /><SkeletonBlock className="h-3 w-36 rounded-full" /></div><SkeletonBlock className="h-6 w-28 rounded-full" /></div>
              <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((field) => <SkeletonBlock key={field} className="h-10 rounded-lg" />)}</div>
              <div className="mt-4 flex justify-end gap-3"><SkeletonBlock className="h-10 w-36 rounded-full" /><SkeletonBlock className="h-10 w-28 rounded-full" /></div>
            </article>
          ))}
        </LoadingRegion>
      ) : requests.length === 0 && error ? null : requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Clock3 className="mx-auto text-slate-400" size={28} />
          <p className="mt-3 font-semibold text-slate-800">No pending credit redemptions</p>
        </div>
      ) : (
        <ContentFadeIn className="grid gap-4">
          {requests.map((request) => (
            <article key={request.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#a95636]">{request.studentEmail || 'Student account'}</p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{request.studentName}</h2>
                  <p className="mt-1 text-sm text-slate-500">Requested {new Date(request.createdAt).toLocaleString('en-LK')}</p>
                </div>
                <StatusPill tone="amber"><Clock3 className="mr-1 inline" size={14} /> Pending review</StatusPill>
              </div>

              <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <p><span className="text-slate-500">Payout amount</span><br /><strong>{formatAmount(request.amount)}</strong></p>
                <p><span className="text-slate-500">Bank</span><br /><strong>{request.bankName}</strong></p>
                <p><span className="text-slate-500">Branch</span><br /><strong>{request.bankBranch}</strong></p>
                <p><span className="text-slate-500">Account holder</span><br /><strong>{request.accountName}</strong></p>
                <p><span className="text-slate-500">Account number</span><br /><strong className="break-all">{request.accountNumber}</strong></p>
                <p><span className="text-slate-500">Request reference</span><br /><strong className="break-all">{request.id}</strong></p>
              </div>

              <div className="mt-4 flex flex-wrap justify-end gap-3">
                <button type="button" onClick={() => void review(request.id, 'reject')} disabled={busyId === request.id} className={secondaryButtonClass}>
                  <XCircle size={16} /> Reject and restore credit
                </button>
                <button type="button" onClick={() => void review(request.id, 'paid')} disabled={busyId === request.id} className={primaryButtonClass}>
                  <CheckCircle2 size={16} /> {busyId === request.id ? 'Updating…' : 'Mark as paid'}
                </button>
              </div>
            </article>
          ))}
        </ContentFadeIn>
      )}
    </>
  )
}
