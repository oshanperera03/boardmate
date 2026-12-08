import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Alert, ContentFadeIn, LoadingRegion, PageTitle, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonWidget, StatusPill } from '../../components/common/UI'
import { useAuth } from '../../contexts/AuthContext'
import {
  getStudentBookingCredits,
  getStudentCreditRedemptionRequests,
  requestStudentCreditRedemption,
  type BookingCreditLedgerItem,
  type StudentCreditRedemptionRequest,
} from '../../services/bookings/bookingService'
import { getAppErrorMessage } from '../../utils/validation'

function formatCreditAmount(amount: number): string {
  return `LKR ${amount.toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function entryLabel(entry: BookingCreditLedgerItem): string {
  if (entry.reference === 'Credit reserved for a bank redemption request.') return 'Bank redemption request pending'
  if (entry.reference === 'Credit redeemed to bank.') return 'Credit redeemed to bank'
  if (entry.reference === 'Credit redemption request rejected; credit restored.') return 'Redemption request declined'
  if (entry.reference === 'Credit returned after a rejected redemption request.') return 'Credit returned after rejected redemption'
  if (entry.entryType === 'credit') return 'Credit added'
  if (entry.entryType === 'debit') return 'Credit used'
  return 'Refund issued'
}

function redemptionStatus(status: StudentCreditRedemptionRequest['status']): {
  label: string
  tone: 'amber' | 'green' | 'red'
} {
  if (status === 'paid') return { label: 'Paid', tone: 'green' }
  if (status === 'rejected') return { label: 'Declined', tone: 'red' }
  return { label: 'Pending review', tone: 'amber' }
}

export function StudentCreditsPage() {
  const { profile } = useAuth()
  const [balance, setBalance] = useState(0)
  const [entries, setEntries] = useState<BookingCreditLedgerItem[]>([])
  const [redemptionRequests, setRedemptionRequests] = useState<StudentCreditRedemptionRequest[]>([])
  const [creditsLoading, setCreditsLoading] = useState(true)
  const [redemptionsLoading, setRedemptionsLoading] = useState(true)
  const [creditsError, setCreditsError] = useState('')
  const [redemptionsError, setRedemptionsError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [redemptionStep, setRedemptionStep] = useState<'question' | 'another' | 'details' | null>(null)
  const [bankName, setBankName] = useState('')
  const [accountName, setAccountName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [bankBranch, setBankBranch] = useState('')
  const hasPendingRedemption = redemptionRequests.some((request) => request.status === 'pending')

  const loadCredits = useCallback(async () => {
    if (!profile?.uid) return
    const creditsRequest = getStudentBookingCredits(profile.uid)
      .then((result) => {
        setBalance(result.balance)
        setEntries(result.entries)
      })
      .catch((issue: unknown) => setCreditsError(getAppErrorMessage(issue)))
      .finally(() => setCreditsLoading(false))
    const redemptionsRequest = getStudentCreditRedemptionRequests(profile.uid)
      .then(setRedemptionRequests)
      .catch((issue: unknown) => setRedemptionsError(getAppErrorMessage(issue)))
      .finally(() => setRedemptionsLoading(false))
    await Promise.all([creditsRequest, redemptionsRequest])
  }, [profile])

  useEffect(() => {
    void loadCredits()
  }, [loadCredits])

  async function submitRedemption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSuccessMessage('')
    if (balance <= 0) return setError('There is no available credit to redeem.')
    setBusy(true)
    try {
      await requestStudentCreditRedemption({ bankName, accountName, accountNumber, bankBranch })
      setRedemptionStep(null)
      setBankName('')
      setAccountName('')
      setAccountNumber('')
      setBankBranch('')
      setSuccessMessage('Your full credit balance request was submitted for administrator review. The requested amount is reserved while it is reviewed.')
      await loadCredits()
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle
        eyebrow="Student workspace"
        title="Booking credits"
        description="Review eligible payments carried forward from a previous boarding."
        action={<Link to="/student/search" className={primaryButtonClass}>Find a boarding</Link>}
      />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {successMessage && <div className="mb-5"><Alert type="success">{successMessage}</Alert></div>}
      {creditsLoading ? (
        <LoadingRegion label="Loading available credit" className="rounded-2xl border border-[#eee4d8] bg-[#fff8f1] p-6 sm:p-8">
            <SkeletonBlock className="h-4 w-32 rounded-full" />
            <SkeletonBlock className="mt-3 h-9 w-48 rounded-lg" />
            <SkeletonBlock className="mt-4 h-3 w-full max-w-2xl rounded-full" />
            <SkeletonBlock className="mt-2 h-3 w-3/4 max-w-xl rounded-full" />
            <SkeletonBlock className="mt-5 h-10 w-44 rounded-full" />
        </LoadingRegion>
      ) : creditsError ? <Alert>{creditsError}</Alert> : (
        <ContentFadeIn>
          <section className="rounded-2xl border border-[#eee4d8] bg-[#fff8f1] p-6 sm:p-8">
            <p className="text-sm font-semibold text-[#945131]">Available credit</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{formatCreditAmount(balance)}</p>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
              Credit is automatically applied to the initial payment on your next booking. You pay any shortfall, and excess credit stays available for a later booking.
            </p>
            {hasPendingRedemption && (
              <div className="mt-4 max-w-2xl">
                <Alert type="info">You have a bank redemption request awaiting review. Its amount is reserved and cannot be used for a booking while the request is pending.</Alert>
              </div>
            )}
            {redemptionsLoading ? (
              <LoadingRegion label="Checking pending redemptions" className="mt-5"><SkeletonBlock className="h-10 w-44 rounded-full" /></LoadingRegion>
            ) : !redemptionsError && balance > 0 && !hasPendingRedemption && (
              <button
                type="button"
                onClick={() => { setError(''); setSuccessMessage(''); setRedemptionStep('question') }}
                className={`${primaryButtonClass} mt-5`}
              >
                Redeem credits to bank
              </button>
            )}
          </section>
        </ContentFadeIn>
      )}

      {!creditsLoading && !creditsError && redemptionStep === 'question' && (
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Have you found your boarding?</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">If you have, you can continue to request a payout of your full available credit. If not, your credit can help cover the initial payment for another booking.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" onClick={() => setRedemptionStep('details')} className={primaryButtonClass}>Yes, continue to redeem</button>
                <button type="button" onClick={() => setRedemptionStep('another')} className={secondaryButtonClass}>Not yet</button>
                <button type="button" onClick={() => setRedemptionStep(null)} className={secondaryButtonClass}>Cancel</button>
              </div>
            </section>
      )}

      {!creditsLoading && !creditsError && redemptionStep === 'another' && (
            <section className="mt-6 rounded-2xl border border-[#ead1bf] bg-[#fff8f1] p-6">
              <h2 className="text-lg font-bold text-slate-900">You can use this credit for another booking</h2>
              <p className="mt-2 text-sm leading-6 text-slate-700">Find another boarding and your available credit will be applied to its initial payment. You can also continue with a bank redemption request instead.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/student/search" className={primaryButtonClass}>Find another boarding</Link>
                <button type="button" onClick={() => setRedemptionStep('details')} className={secondaryButtonClass}>Continue redeeming</button>
                <button type="button" onClick={() => setRedemptionStep(null)} className={secondaryButtonClass}>Cancel</button>
              </div>
            </section>
      )}

      {!creditsLoading && !creditsError && redemptionStep === 'details' && (
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-lg font-bold text-slate-900">Bank details for payout</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Requesting the full balance of <strong>{formatCreditAmount(balance)}</strong>. An administrator will review your request and mark it paid after the transfer is sent. The amount will be reserved while the request is pending.
              </p>
              <form onSubmit={submitRedemption} className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                  Bank name
                  <input value={bankName} onChange={(event) => setBankName(event.target.value)} required minLength={2} maxLength={120} autoComplete="organization" className="h-11 rounded-lg border border-[#e8e1d8] px-3.5 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15" />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                  Account holder name
                  <input value={accountName} onChange={(event) => setAccountName(event.target.value)} required minLength={2} maxLength={120} autoComplete="name" className="h-11 rounded-lg border border-[#e8e1d8] px-3.5 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15" />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                  Account number
                  <input value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} required minLength={4} maxLength={64} autoComplete="off" className="h-11 rounded-lg border border-[#e8e1d8] px-3.5 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15" />
                </label>
                <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                  Bank branch
                  <input value={bankBranch} onChange={(event) => setBankBranch(event.target.value)} required minLength={2} maxLength={120} autoComplete="organization" className="h-11 rounded-lg border border-[#e8e1d8] px-3.5 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15" />
                </label>
                <div className="flex flex-wrap justify-end gap-3 sm:col-span-2">
                  <button type="button" onClick={() => setRedemptionStep('question')} className={secondaryButtonClass} disabled={busy}>Back</button>
                  <button type="submit" className={primaryButtonClass} disabled={busy}>
                    {busy ? 'Submitting…' : 'Submit redemption request'}
                  </button>
                </div>
              </form>
            </section>
      )}

      {redemptionsLoading ? (
        <section className="mt-7">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Redemption requests</h2>
          <LoadingRegion label="Loading redemption requests"><SkeletonWidget rows={2} /></LoadingRegion>
        </section>
      ) : redemptionsError ? (
        <div className="mt-7"><Alert>{redemptionsError}</Alert></div>
      ) : redemptionRequests.length > 0 && (
            <section className="mt-7">
              <h2 className="mb-4 text-lg font-bold text-slate-900">Redemption requests</h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {redemptionRequests.map((request) => {
                  const status = redemptionStatus(request.status)
                  return (
                    <article key={request.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 last:border-b-0 sm:px-5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">{formatCreditAmount(request.amount)}</p>
                          <StatusPill tone={status.tone}>{status.label}</StatusPill>
                        </div>
                        <p className="mt-1 text-xs text-slate-500">Requested {new Date(request.createdAt).toLocaleString('en-LK')}</p>
                        {request.rejectionReason && <p className="mt-1 text-sm text-rose-700">Reason: {request.rejectionReason}</p>}
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
      )}

          <section className="mt-7">
            <h2 className="mb-4 text-lg font-bold text-slate-900">Credit history</h2>
            {creditsLoading ? (
              <LoadingRegion label="Loading credit history"><SkeletonWidget rows={4} /></LoadingRegion>
            ) : creditsError ? (
              <Alert>{creditsError}</Alert>
            ) : entries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="font-semibold text-slate-800">No booking credits yet</p>
                <p className="mt-1 text-sm text-slate-500">Eligible credit from a boarding change will appear here.</p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                {entries.map((entry) => (
                  <article key={entry.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 last:border-b-0 sm:px-5">
                    <div>
                      <p className="font-semibold text-slate-900">{entryLabel(entry)}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {entry.reference || 'Booking credit adjustment'} · {new Date(entry.createdAt).toLocaleString('en-LK')}
                      </p>
                    </div>
                    <strong className={entry.entryType === 'credit' ? 'text-emerald-700' : 'text-slate-700'}>
                      {entry.entryType === 'credit' ? '+' : '−'}{formatCreditAmount(entry.amount)}
                    </strong>
                  </article>
                ))}
              </div>
            )}
          </section>
    </>
  )
}
