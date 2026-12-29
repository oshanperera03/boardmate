import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Clock3, Sparkles, XCircle } from 'lucide-react'
import { Alert, ContentFadeIn, LoadingRegion, PageTitle, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonHeading, SkeletonParagraph, StatusPill } from '../../components/common/UI'
import {
  getLegacyFeaturedListingReviewItems,
  getFeaturedPropertyReviewItems,
  reviewFeaturedPropertyPromotion,
  reviewLegacyFeaturedListing,
  type LegacyFeaturedListingReviewItem,
  type FeaturedPropertyReviewItem,
} from '../../services/featuredListings/featuredListingService'
import { getAppErrorMessage } from '../../utils/validation'
import { toDate } from '../../services/supabase/helpers'

function formatPaymentDate(value: string | null): string {
  return toDate(value)?.toLocaleString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }) || '—'
}

function formatPromotionStart(value: string): string {
  return toDate(value)?.toLocaleDateString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }) || '—'
}

export function FeaturedListingApprovalsPage() {
  const [requests, setRequests] = useState<FeaturedPropertyReviewItem[]>([])
  const [legacyRequests, setLegacyRequests] = useState<LegacyFeaturedListingReviewItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busyRequestId, setBusyRequestId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const fetchRequests = useCallback(async (): Promise<FeaturedPropertyReviewItem[]> => {
    return getFeaturedPropertyReviewItems()
  }, [])

  const fetchLegacyRequests = useCallback(async (): Promise<LegacyFeaturedListingReviewItem[]> => {
    return getLegacyFeaturedListingReviewItems()
  }, [])

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [propertyItems, legacyItems] = await Promise.all([fetchRequests(), fetchLegacyRequests()])
      setRequests(propertyItems)
      setLegacyRequests(legacyItems)
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    void Promise.all([fetchRequests(), fetchLegacyRequests()])
      .then(([propertyItems, legacyItems]) => {
        if (active) {
          setRequests(propertyItems)
          setLegacyRequests(legacyItems)
        }
      })
      .catch((issue: unknown) => {
        if (active) setError(getAppErrorMessage(issue))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [fetchLegacyRequests, fetchRequests])

  async function review(propertyId: string, decision: 'approve' | 'reject') {
    setBusyRequestId(propertyId)
    setError('')
    setMessage('')
    try {
      await reviewFeaturedPropertyPromotion(propertyId, decision)
      setMessage(decision === 'approve'
        ? 'Payment approved. The property will be promoted for 7 days from the requested date, or from now if that date has passed.'
        : 'The property promotion payment was rejected.')
      setLoading(true)
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusyRequestId('')
    }
  }

  async function reviewLegacy(roomId: string, decision: 'approve' | 'reject') {
    setBusyRequestId(roomId)
    setError('')
    setMessage('')
    try {
      await reviewLegacyFeaturedListing(roomId, decision)
      setMessage(decision === 'approve'
        ? 'Legacy room promotion approved. Its property card will remain promoted for 7 days.'
        : 'Legacy room promotion payment was rejected.')
      await load()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusyRequestId('')
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Administrator workspace"
        title="Property promotion approvals"
        description="Review bank-transfer screenshots and scheduled start dates. Verified ePay promotions activate automatically; approved cards appear before standard search results for 7 days."
        action={<StatusPill tone="blue">LKR 200 · 7 days</StatusPill>}
      />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {message && <div className="mb-5"><Alert type="success">{message}</Alert></div>}
      {loading ? (
        <LoadingRegion label="Loading property promotion requests" className="grid gap-4">
          {[1, 2, 3].map((item) => (
            <article key={item} aria-hidden="true" className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex-1 space-y-3"><SkeletonBlock className="h-3 w-36 rounded-full" /><SkeletonHeading className="h-5 w-56 max-w-full" /><SkeletonBlock className="h-3 w-48 max-w-full rounded-full" /></div><SkeletonBlock className="h-6 w-40 rounded-full" /></div>
              <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-4">{[1, 2, 3, 4].map((field) => <SkeletonBlock key={field} className="h-10 rounded-lg" />)}</div>
              <SkeletonBlock className="mt-4 h-40 w-full max-w-sm rounded-lg" />
              <SkeletonParagraph lines={1} className="mt-4" />
              <div className="mt-4 flex justify-end gap-3"><SkeletonBlock className="h-10 w-24 rounded-full" /><SkeletonBlock className="h-10 w-24 rounded-full" /></div>
            </article>
          ))}
        </LoadingRegion>
      ) : requests.length === 0 && !legacyRequests.length && error ? null : requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Sparkles className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-3 text-lg font-bold text-slate-900">No new property promotions awaiting review</h2>
          <p className="mt-2 text-sm text-slate-500">Owner payment proofs will appear here.</p>
        </div>
      ) : (
        <ContentFadeIn className="grid gap-4">
          {requests.map(({ promotion, propertyName, propertyCity, ownerName, ownerEmail, paymentProofUrl, canApprove }) => (
            <article key={promotion.propertyId} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#a95636]">{propertyCity || 'Property promotion'}</p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{propertyName}</h2>
                  <p className="mt-1 text-sm text-slate-500">{ownerName}{ownerEmail ? ` · ${ownerEmail}` : ''}</p>
                </div>
                <StatusPill tone="amber"><Clock3 className="mr-1 inline" size={14} /> Payment marked as made</StatusPill>
              </div>
              <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-4">
                <p><span className="text-slate-500">Amount</span><br /><strong className="text-slate-800">LKR 200</strong></p>
                <p><span className="text-slate-500">Plan</span><br /><strong className="text-slate-800">7-day property promotion</strong></p>
                <p><span className="text-slate-500">Payment marked</span><br /><strong className="text-slate-800">{formatPaymentDate(promotion.paymentMarkedAt)}</strong></p>
                <p><span className="text-slate-500">Requested start</span><br /><strong className="text-slate-800">{formatPromotionStart(promotion.startsAt)}</strong></p>
              </div>
              {paymentProofUrl ? (
                <a href={paymentProofUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block">
                  <img src={paymentProofUrl} alt={`Payment proof for ${propertyName}`} className="max-h-80 rounded-lg border border-slate-200 object-contain" />
                  <span className="mt-2 block text-sm font-semibold text-[#a95636]">Open full payment screenshot</span>
                </a>
              ) : promotion.paymentMethod !== 'bank_transfer' ? (
                <div className="mt-4">
                  <Alert type="success">
                    Gateway verified this payment server-side{promotion.paymentOrderId ? ` (order ${promotion.paymentOrderId})` : ''}.
                  </Alert>
                </div>
              ) : (
                <div className="mt-4"><Alert>There is no payment screenshot attached to this older request.</Alert></div>
              )}
              {!canApprove && <div className="mt-4"><Alert>This property no longer has an active room with spaces available, so it cannot be promoted.</Alert></div>}
              <div className="mt-4 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  onClick={() => void review(promotion.propertyId, 'reject')}
                  disabled={busyRequestId === promotion.propertyId}
                  className={secondaryButtonClass}
                >
                  <XCircle size={16} /> Reject
                </button>
                <button
                  type="button"
                  onClick={() => void review(promotion.propertyId, 'approve')}
                  disabled={busyRequestId === promotion.propertyId || !canApprove}
                  className={primaryButtonClass}
                >
                  <CheckCircle2 size={16} /> {busyRequestId === promotion.propertyId ? 'Reviewing…' : 'Approve payment'}
                </button>
              </div>
            </article>
          ))}
        </ContentFadeIn>
      )}
      {legacyRequests.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold text-slate-900">Legacy room promotion requests</h2>
          <p className="mb-4 text-sm text-slate-500">Existing room promotion requests are kept separate and are not converted to property promotions.</p>
          <div className="grid gap-4">
            {legacyRequests.map(({ promotion, propertyName, propertyCity, roomName, ownerName, ownerEmail, paymentProofUrl, canApprove }) => (
              <article key={promotion.roomId} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">{propertyCity || 'Legacy room promotion'} · {roomName}</p>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">{propertyName}</h3>
                    <p className="mt-1 text-sm text-slate-500">{ownerName}{ownerEmail ? ` · ${ownerEmail}` : ''}</p>
                  </div>
                  <StatusPill tone="amber"><Clock3 className="mr-1 inline" size={14} /> Legacy request</StatusPill>
                </div>
                <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-3">
                  <p><span className="text-slate-500">Amount</span><br /><strong className="text-slate-800">LKR 200</strong></p>
                  <p><span className="text-slate-500">Payment marked</span><br /><strong className="text-slate-800">{formatPaymentDate(promotion.paymentMarkedAt)}</strong></p>
                  <p><span className="text-slate-500">Requested start</span><br /><strong className="text-slate-800">{formatPromotionStart(promotion.startsAt)}</strong></p>
                </div>
                {paymentProofUrl && (
                  <a href={paymentProofUrl} target="_blank" rel="noreferrer" className="mt-4 inline-block">
                    <img src={paymentProofUrl} alt={`Legacy payment proof for ${roomName}`} className="max-h-80 rounded-lg border border-slate-200 object-contain" />
                    <span className="mt-2 block text-sm font-semibold text-[#a95636]">Open full payment screenshot</span>
                  </a>
                )}
                {!canApprove && <div className="mt-4"><Alert>This room is no longer active with available spaces, so this legacy promotion cannot be approved.</Alert></div>}
                <div className="mt-4 flex flex-wrap justify-end gap-3">
                  <button type="button" onClick={() => void reviewLegacy(promotion.roomId, 'reject')} disabled={busyRequestId === promotion.roomId} className={secondaryButtonClass}><XCircle size={16} /> Reject</button>
                  <button type="button" onClick={() => void reviewLegacy(promotion.roomId, 'approve')} disabled={busyRequestId === promotion.roomId || !canApprove} className={primaryButtonClass}><CheckCircle2 size={16} /> {busyRequestId === promotion.roomId ? 'Reviewing…' : 'Approve payment'}</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
