import { useEffect, useState, type ReactNode } from 'react'
import { Building2, Check, Clock3, ShieldAlert, Sparkles, Users, X } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ScrollReveal } from '../../components/animations/ScrollReveal'
import { OwnerTable } from '../../components/admin/OwnerTable'
import { Alert, ContentFadeIn, Field, LoadingRegion, PageTitle, PageTitleSkeleton, SkeletonBlock, SkeletonProfile, SkeletonStat, SkeletonTable, SkeletonWidget, StatusPill } from '../../components/common/UI'
import { useAuth } from '../../contexts/AuthContext'
import {
  getPendingBookingCommissionProofSummaries,
  getPendingCreditRedemptionSummaries,
  subscribeToNotifications,
  type PendingBookingCommissionProofSummaryResult,
  type PendingCreditRedemptionSummaryResult,
} from '../../services/bookings/bookingService'
import { getPendingFeaturedProperties, getPendingLegacyFeaturedListings } from '../../services/featuredListings/featuredListingService'
import { getPendingProperties, reviewProperty } from '../../services/properties/propertyService'
import { getAllUsers, getOwner, getOwners, getPendingOwners, reviewOwner, suspendOwner } from '../../services/users/userService'
import type { PropertyDocument } from '../../types/property'
import type { UserProfile } from '../../types/user'
import { getAppErrorMessage } from '../../utils/validation'

function getDate(value: UserProfile['createdAt']): string {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' })
}

function ActivityList({ users, loading, error }: { users: UserProfile[]; loading: boolean; error: boolean }) {
  if (loading) {
    return (
      <LoadingRegion label="Loading recent registration activity" className="divide-y divide-slate-100">
        {[1, 2, 3].map((item) => <SkeletonProfile key={item} className="py-3.5" />)}
      </LoadingRegion>
    )
  }
  if (error) return <p className="py-8 text-center text-sm text-slate-500">Registration activity could not be loaded.</p>
  if (!users.length) return <p className="py-8 text-center text-sm text-slate-500">No registrations yet.</p>
  return (
    <ul className="divide-y divide-slate-100">
      {users.slice(0, 6).map((user, index) => (
        <li key={user.uid} className={`reveal-text reveal-text-delay-${index % 3 + 1} flex items-center justify-between gap-4 py-3.5`}>
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#fff0e6] text-sm font-bold text-[#a95636]">{user.fullName.charAt(0).toUpperCase()}</span>
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{user.fullName}</p><p className="truncate text-xs capitalize text-slate-500">{user.role} · {user.email}</p></div>
          </div>
          <span className="shrink-0 text-xs text-slate-400">{getDate(user.createdAt)}</span>
        </li>
      ))}
    </ul>
  )
}

function RequestQueuePanel({
  title,
  description,
  to,
  count,
  loading,
  loadingLabel,
  emptyLabel,
  children,
}: {
  title: string
  description: string
  to: string
  count: number | null
  loading: boolean
  loadingLabel: string
  emptyLabel: string
  children: ReactNode
}) {
  return (
    <ScrollReveal className="rounded-[24px] border border-[#e7e5df] bg-white px-5 shadow-[0_8px_30px_rgba(27,39,35,0.04)] sm:px-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-5">
        <div>
          <h2 className="font-serif text-xl text-[#202321]">{title}</h2>
          <p className="mt-1 text-xs text-slate-500">{description}</p>
        </div>
        <Link to={to} className="text-sm font-semibold text-[#a95636]">Review all ({loading ? <SkeletonBlock className="inline-block h-3 w-6 rounded-full align-middle" /> : count ?? '—'}) →</Link>
      </div>
      {loading ? (
        <LoadingRegion label={loadingLabel} className="divide-y divide-slate-100">
          {[1, 2, 3].map((item) => (
            <div key={item} aria-hidden="true" className="flex items-center gap-3 py-4">
              <SkeletonBlock className="size-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2"><SkeletonBlock className="h-3.5 w-2/3 rounded-full" /><SkeletonBlock className="h-3 w-1/2 rounded-full" /></div>
              <SkeletonBlock className="h-5 w-16 rounded-full" />
            </div>
          ))}
        </LoadingRegion>
      ) : count === null ? (
        <p className="py-6 text-center text-sm text-slate-500">Could not load requests. See the alert above or open the review page.</p>
      ) : count === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">{emptyLabel}</p>
      ) : (
        <ul className="divide-y divide-slate-100">{children}</ul>
      )}
    </ScrollReveal>
  )
}

export function AdminDashboard() {
  const { profile } = useAuth()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [pendingProperties, setPendingProperties] = useState<PropertyDocument[]>([])
  const [propertyRequestsLoading, setPropertyRequestsLoading] = useState(true)
  const [propertyRequestsError, setPropertyRequestsError] = useState(false)
  const [pendingOwnerApprovals, setPendingOwnerApprovals] = useState<UserProfile[] | null>(null)
  const [ownerApprovalsLoading, setOwnerApprovalsLoading] = useState(true)
  const [creditRedemptionSummary, setCreditRedemptionSummary] = useState<PendingCreditRedemptionSummaryResult | null>(null)
  const [creditRedemptionsLoading, setCreditRedemptionsLoading] = useState(true)
  const [bookingPaymentSummary, setBookingPaymentSummary] = useState<PendingBookingCommissionProofSummaryResult | null>(null)
  const [bookingPaymentsLoading, setBookingPaymentsLoading] = useState(true)
  const [propertyPromotionCount, setPropertyPromotionCount] = useState(0)
  const [propertyPromotionLoading, setPropertyPromotionLoading] = useState(true)
  const [propertyPromotionError, setPropertyPromotionError] = useState(false)
  const [legacyPromotionCount, setLegacyPromotionCount] = useState(0)
  const [legacyPromotionLoading, setLegacyPromotionLoading] = useState(true)
  const [legacyPromotionError, setLegacyPromotionError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [usersError, setUsersError] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    getAllUsers().then(setUsers).catch((issue: unknown) => {
      setUsersError(true)
      setError(getAppErrorMessage(issue))
    }).finally(() => setLoading(false))
    getPendingFeaturedProperties()
      .then((requests) => setPropertyPromotionCount(requests.length))
      .catch((issue: unknown) => { setPropertyPromotionError(true); setError(getAppErrorMessage(issue)) })
      .finally(() => setPropertyPromotionLoading(false))
    getPendingLegacyFeaturedListings()
      .then((requests) => setLegacyPromotionCount(requests.length))
      .catch((issue: unknown) => { setLegacyPromotionError(true); setError(getAppErrorMessage(issue)) })
      .finally(() => setLegacyPromotionLoading(false))
    getPendingProperties()
      .then(setPendingProperties)
      .catch((issue: unknown) => { setPropertyRequestsError(true); setError(getAppErrorMessage(issue)) })
      .finally(() => setPropertyRequestsLoading(false))
    getPendingOwners()
      .then(setPendingOwnerApprovals)
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setOwnerApprovalsLoading(false))
    getPendingCreditRedemptionSummaries()
      .then(setCreditRedemptionSummary)
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setCreditRedemptionsLoading(false))
    getPendingBookingCommissionProofSummaries()
      .then(setBookingPaymentSummary)
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setBookingPaymentsLoading(false))
  }, [])

  useEffect(() => {
    if (profile?.role !== 'admin') return
    return subscribeToNotifications(profile.uid, (notifications) => {
      if (notifications.some((notification) => notification.type === 'featured_property_payment')) {
        void getPendingFeaturedProperties()
          .then((requests) => setPropertyPromotionCount(requests.length))
          .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      }
      if (notifications.some((notification) => notification.type === 'featured_listing_payment')) {
        void getPendingLegacyFeaturedListings()
          .then((requests) => setLegacyPromotionCount(requests.length))
          .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      }
    }, setError)
  }, [profile?.role, profile?.uid])

  const students = users.filter((user) => user.role === 'student').length
  const owners = users.filter((user) => user.role === 'owner')
  const pending = owners.filter((user) => user.approvalStatus === 'pending').length
  const approved = owners.filter((user) => user.approvalStatus === 'approved').length
  const rejected = owners.filter((user) => user.approvalStatus === 'rejected').length
  const stats = [
    { label: 'Students', value: usersError ? '—' : students, icon: Users, tone: 'bg-[#fff0e6] text-[#a95636]', detail: usersError ? 'Could not load accounts' : 'Registered accounts', to: '/admin/users', loading, failed: usersError },
    { label: 'Owner accounts', value: usersError ? '—' : owners.length, icon: Users, tone: 'bg-[#f5ede4] text-[#514a44]', detail: usersError ? 'Could not load accounts' : `${approved} approved · ${pending} pending · ${rejected} rejected`, to: '/admin/users', loading, failed: usersError },
    { label: 'Property requests', value: propertyRequestsError ? '—' : pendingProperties.length, icon: Building2, tone: 'bg-amber-50 text-amber-700', detail: propertyRequestsError ? 'Could not load requests' : 'Awaiting review', to: '/admin/properties', loading: propertyRequestsLoading },
    { label: 'Promotions to review', value: propertyPromotionError || legacyPromotionError ? '—' : propertyPromotionCount + legacyPromotionCount, icon: Sparkles, tone: 'bg-[#fff0e9] text-[#c85c35]', detail: propertyPromotionError || legacyPromotionError ? 'Could not load requests' : 'Payment proofs', to: '/admin/featured-listings', loading: propertyPromotionLoading || legacyPromotionLoading },
  ]

  return (
    <>
      <ScrollReveal className="relative isolate overflow-hidden rounded-[28px] bg-[#f7f1e8] text-[#242323] shadow-[0_16px_45px_rgba(62,48,37,0.08)]">
        <img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1800&q=85" alt="" loading="lazy" className="cinematic-image absolute inset-y-0 right-0 h-full w-full object-cover opacity-20 sm:opacity-40 lg:w-[56%] lg:opacity-100" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#f7f1e8] via-[#f7f1e8]/90 to-[#f7f1e8]/45 lg:via-[#f7f1e8]/85 lg:to-transparent" />
        <div className="relative flex flex-wrap items-end justify-between gap-5 p-6 sm:p-8 lg:p-10">
          <div className="max-w-2xl">
            <p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">Administrator workspace</p>
            <h1 className="reveal-text reveal-text-delay-1 mt-2 font-serif text-4xl tracking-tight sm:text-5xl">Platform overview</h1>
            <p className="reveal-text reveal-text-delay-2 mt-3 text-sm leading-6 text-[#6c6259]">Review registrations, property submissions, payout requests and promotion proofs from one place.</p>
          </div>
          <div className="reveal-text reveal-text-delay-3 flex flex-wrap gap-2">
            <Link to="/admin/requests" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#c85d3b] px-4 text-sm font-bold text-white transition hover:bg-[#a9472a]">Review owners <Clock3 size={15} /></Link>
            <Link to="/admin/properties" className="inline-flex min-h-10 items-center rounded-full border border-[#dfd2c4] bg-white/80 px-4 text-sm font-semibold text-[#39332e] transition hover:bg-white">Properties</Link>
            <Link to="/admin/featured-listings" className="inline-flex min-h-10 items-center rounded-full border border-[#dfd2c4] bg-white/80 px-4 text-sm font-semibold text-[#39332e] transition hover:bg-white">Promotions</Link>
          </div>
        </div>
      </ScrollReveal>
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      <ScrollReveal className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tone, detail, to, loading: statLoading }, index) => statLoading ? (
          <SkeletonStat key={label} className={`reveal-text reveal-text-delay-${index + 1}`} />
        ) : (
          <Link key={label} to={to} className={`content-fade-in reveal-text reveal-text-delay-${index + 1} rounded-[22px] border border-[#eee4d8] bg-white p-4 transition duration-300 hover:-translate-y-1 hover:border-[#d36a45]/40 hover:shadow-[0_14px_40px_rgba(62,48,37,0.08)] focus:outline-none focus:ring-2 focus:ring-[#d36a45]`}>
            <div className="flex items-center justify-between gap-2"><div className="grid size-9 place-items-center rounded-xl bg-[#faf4ed]"><Icon size={18} className="text-[#a95636]" /></div><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${tone}`}>{detail}</span></div>
            <p className="mt-3 font-serif text-3xl tracking-tight text-[#202321]">{value}</p><p className="mt-0.5 text-sm font-medium text-[#777a75]">{label}</p>
          </Link>
        ))}
      </ScrollReveal>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
      <RequestQueuePanel
        title="Pending property requests"
        description="Property listings waiting for administrator review"
        to="/admin/properties"
        count={propertyRequestsError ? null : pendingProperties.length}
        loading={propertyRequestsLoading}
        loadingLabel="Loading property requests"
        emptyLabel="There are no property submissions waiting for review."
      >
        {pendingProperties.slice(0, 5).map((property, index) => (
          <li key={property.id} className={`reveal-text reveal-text-delay-${index % 3 + 1} flex flex-wrap items-center justify-between gap-3 py-4`}>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{property.propertyName}</p>
              <p className="mt-1 truncate text-xs text-slate-500">{property.location.city} · {property.location.address}</p>
            </div>
            <StatusPill tone="amber">Pending</StatusPill>
          </li>
        ))}
      </RequestQueuePanel>
      <RequestQueuePanel
        title="Pending approval requests"
        description="Owner registrations waiting for administrator review"
        to="/admin/requests"
        count={pendingOwnerApprovals?.length ?? null}
        loading={ownerApprovalsLoading}
        loadingLabel="Loading approval requests"
        emptyLabel="There are no owner registrations waiting for review."
      >
        {(pendingOwnerApprovals ?? []).slice(0, 5).map((owner, index) => (
          <li key={owner.uid} className={`reveal-text reveal-text-delay-${index % 3 + 1} flex flex-wrap items-center justify-between gap-3 py-4`}>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{owner.fullName}</p>
              <p className="mt-1 truncate text-xs text-slate-500">{owner.email} · {getDate(owner.createdAt)}</p>
            </div>
            <StatusPill tone="amber">Pending</StatusPill>
          </li>
        ))}
      </RequestQueuePanel>
      <RequestQueuePanel
        title="Pending credit redemption requests"
        description="Student credit payouts waiting for administrator review"
        to="/admin/credit-redemptions"
        count={creditRedemptionSummary?.count ?? null}
        loading={creditRedemptionsLoading}
        loadingLabel="Loading credit redemption requests"
        emptyLabel="There are no credit redemptions waiting for review."
      >
        {(creditRedemptionSummary?.items ?? []).map((request, index) => (
          <li key={request.id} className={`reveal-text reveal-text-delay-${index % 3 + 1} flex flex-wrap items-center justify-between gap-3 py-4`}>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{request.studentName}</p>
              <p className="mt-1 text-xs text-slate-500">LKR {request.amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </div>
            <StatusPill tone="amber">Pending</StatusPill>
          </li>
        ))}
      </RequestQueuePanel>
      <RequestQueuePanel
        title="Pending booking payment requests"
        description="Booking payment proofs waiting for administrator review"
        to="/admin/booking-payments"
        count={bookingPaymentSummary?.count ?? null}
        loading={bookingPaymentsLoading}
        loadingLabel="Loading booking payment requests"
        emptyLabel="There are no booking payments waiting for review."
      >
        {(bookingPaymentSummary?.items ?? []).map((request, index) => (
          <li key={request.bookingId} className={`reveal-text reveal-text-delay-${index % 3 + 1} flex flex-wrap items-center justify-between gap-3 py-4`}>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-800">{request.studentName}</p>
              <p className="mt-1 truncate text-xs text-slate-500">{request.propertyName} · {request.roomName}</p>
            </div>
            <StatusPill tone="amber">Pending</StatusPill>
          </li>
        ))}
      </RequestQueuePanel>
      <ScrollReveal className="rounded-[24px] border border-[#e7e5df] bg-white px-5 shadow-[0_8px_30px_rgba(27,39,35,0.04)] sm:px-7 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eee8df] py-5"><div><h2 className="font-serif text-xl text-[#242323]">Recent registration activity</h2><p className="mt-1 text-xs text-slate-500">Latest registered students and boarding owners</p></div><Link to="/admin/users" className="text-sm font-semibold text-[#a95636]">View all users →</Link></div>
        <ActivityList users={users} loading={loading} error={usersError} />
      </ScrollReveal>
      </div>
    </>
  )
}

export function OwnerRequestsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedStatus = searchParams.get('status')
  const status: 'pending' | 'approved' | 'rejected' =
    requestedStatus === 'approved' || requestedStatus === 'rejected' ? requestedStatus : 'pending'
  const [owners, setOwners] = useState<UserProfile[] | null>(null)
  const [loadedStatus, setLoadedStatus] = useState<typeof status | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const isLoading = loading || loadedStatus !== status

  useEffect(() => {
    let isCurrent = true
    const request = status === 'pending' ? getPendingOwners() : getOwners(status)
    void request
      .then((result) => {
        if (isCurrent) {
          setOwners(result)
          setLoadedStatus(status)
          setError('')
        }
      })
      .catch((issue: unknown) => {
        if (isCurrent) {
          setOwners(null)
          setLoadedStatus(status)
          setError(getAppErrorMessage(issue))
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false)
      })
    return () => { isCurrent = false }
  }, [status])

  async function decide(uid: string, decision: 'approve' | 'reject', reason?: string) {
    await reviewOwner(uid, decision, reason)
    setOwners((current) => current?.filter((owner) => owner.uid !== uid) ?? null)
  }

  return (
    <>
      <PageTitle
        eyebrow="Administrator workspace"
        title="Owner management"
        description="Review pending registrations and browse approved or rejected owner accounts."
        action={isLoading
          ? <SkeletonBlock className="h-7 w-28 rounded-full" />
          : <StatusPill tone={status === 'approved' ? 'green' : status === 'rejected' ? 'red' : 'amber'}>{owners?.length ?? '—'} {status === 'pending' ? 'pending' : status}</StatusPill>}
      />
      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-2xl border border-[#eee8df] bg-white p-2" role="group" aria-label="Filter owner accounts by status">
        {([
          { value: 'pending', label: 'Approval requests' },
          { value: 'approved', label: 'Approved owners' },
          { value: 'rejected', label: 'Rejected owners' },
        ] as const).map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={status === tab.value}
            onClick={() => {
              const nextSearchParams = new URLSearchParams(searchParams)
              if (tab.value === 'pending') nextSearchParams.delete('status')
              else nextSearchParams.set('status', tab.value)
              setSearchParams(nextSearchParams)
            }}
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${status === tab.value ? 'bg-[#242323] text-white' : 'text-[#625d57] hover:bg-[#faf6f0] hover:text-[#292522]'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {error && loadedStatus === status && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div>
        {isLoading ? (
          <LoadingRegion label={`Loading ${status} owner accounts`}><SkeletonTable rows={5} /></LoadingRegion>
        ) : owners && (
          <ContentFadeIn>
            <OwnerTable
              users={owners}
              empty={status === 'pending' ? 'There are no owner requests waiting for review.' : `No ${status} owner accounts found.`}
              formatDate={getDate}
              onReview={status === 'pending' ? decide : undefined}
            />
          </ContentFadeIn>
        )}
      </div>
    </>
  )
}

function PropertyRequestsTable({ properties, onReview }: { properties: PropertyDocument[]; onReview: (id: string, decision: 'approve' | 'reject', reason?: string) => Promise<void> }) {
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  async function act(propertyId: string, decision: 'approve' | 'reject') {
    setError('')
    if (decision === 'reject' && !reasons[propertyId]?.trim()) {
      setError('Add a rejection reason before rejecting a property.')
      return
    }
    setBusyId(propertyId)
    try {
      await onReview(propertyId, decision, reasons[propertyId])
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusyId('')
    }
  }

  if (!properties.length) return <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center text-sm text-slate-500">There are no property submissions waiting for review.</div>
  return (
    <>
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[850px] text-left text-sm">
          <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Property</th><th className="px-5 py-3">Location</th><th className="px-5 py-3">Owner ID</th><th className="px-5 py-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {properties.map((property) => {
              const propertyId = property.id || ''
              return (
                <tr key={propertyId} className="align-top">
                  <td className="px-5 py-4"><p className="font-semibold text-slate-800">{property.propertyName}</p><p className="mt-1 text-xs capitalize text-slate-500">{property.propertyType.replaceAll('_', ' ')}</p></td>
                  <td className="px-5 py-4 text-slate-600"><p>{property.location.city}</p><p className="mt-1 text-xs">{property.location.address}</p></td>
                  <td className="break-all px-5 py-4 text-xs text-slate-500">{property.ownerId}</td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <input aria-label={`Rejection reason for ${property.propertyName}`} className="h-9 w-44 rounded-md border border-slate-200 px-2 text-xs" placeholder="Reason if rejecting" value={reasons[propertyId] || ''} onChange={(event) => setReasons({ ...reasons, [propertyId]: event.target.value })} />
                      <button onClick={() => void act(propertyId, 'approve')} disabled={busyId === propertyId} className="inline-flex h-9 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"><Check size={14} /> Approve</button>
                      <button onClick={() => void act(propertyId, 'reject')} disabled={busyId === propertyId} className="inline-flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"><X size={14} /> Reject</button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function PropertyRequestsPage() {
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setError('')
    try {
      setProperties(await getPendingProperties())
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  async function decide(propertyId: string, decision: 'approve' | 'reject', reason?: string) {
    await reviewProperty(propertyId, decision, reason)
    setProperties((current) => current.filter((property) => property.id !== propertyId))
  }

  return (
    <>
      <PageTitle eyebrow="Administrator workspace" title="Property approval requests" description="Review boarding property submissions before they are made available to students." action={loading ? <SkeletonBlock className="h-7 w-24 rounded-full" /> : <StatusPill tone="amber">{properties.length} pending</StatusPill>} />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {loading ? <LoadingRegion label="Loading property requests"><SkeletonTable rows={5} /></LoadingRegion> : error ? null : <ContentFadeIn><PropertyRequestsTable properties={properties} onReview={decide} /></ContentFadeIn>}
    </>
  )
}

export function RegisteredUsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    getAllUsers().then(setUsers).catch((issue: unknown) => setError(getAppErrorMessage(issue))).finally(() => setLoading(false))
  }, [])
  return (
    <>
      <PageTitle eyebrow="Administrator workspace" title="Registered users" description="Students and boarding owners currently registered on the platform." />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {loading ? <LoadingRegion label="Loading registered users"><SkeletonTable rows={6} /></LoadingRegion> : error ? null : (
        <ContentFadeIn className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">User</th><th className="px-5 py-3">Contact</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Registered</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => <tr key={user.uid}>
                <td className="px-5 py-4"><p className="font-semibold text-slate-800">{user.fullName}</p><p className="mt-1 text-xs text-slate-500">{user.uid}</p></td>
                <td className="px-5 py-4 text-slate-600"><p>{user.email}</p><p className="mt-1 text-xs">{user.phoneNumber}</p></td>
                <td className="px-5 py-4 capitalize text-slate-600">{user.role}</td>
                <td className="px-5 py-4"><StatusPill tone={user.accountStatus === 'suspended' ? 'red' : user.role === 'owner' && user.approvalStatus === 'approved' ? 'green' : user.role === 'owner' && user.approvalStatus === 'rejected' ? 'red' : user.role === 'owner' ? 'amber' : 'blue'}>{user.accountStatus === 'suspended' ? 'Suspended' : user.approvalStatus}</StatusPill></td>
                <td className="px-5 py-4 text-slate-600">{getDate(user.createdAt)}</td>
              </tr>)}
            </tbody>
          </table>
          {!users.length && <p className="py-10 text-center text-sm text-slate-500">No registered users.</p>}
        </ContentFadeIn>
      )}
    </>
  )
}

export function OwnerDetailsPage() {
  const { uid } = useParams()
  const [owner, setOwner] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function load() {
    if (!uid) return
    try {
      setOwner(await getOwner(uid))
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void load() }, [uid])

  async function decide(decision: 'approve' | 'reject') {
    if (!uid) return
    setBusy(true)
    setError('')
    setMessage('')
    if (decision === 'reject' && !reason.trim()) {
      setBusy(false)
      setError('A rejection reason is required.')
      return
    }
    try {
      await reviewOwner(uid, decision, reason)
      await load()
      setMessage(`Owner request ${decision === 'approve' ? 'approved' : 'rejected'}.`)
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  async function handleSuspend() {
    if (!uid) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await suspendOwner(uid)
      await load()
      setMessage('Owner account suspended.')
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <LoadingRegion label="Loading owner details">
        <PageTitleSkeleton />
        <div className="grid max-w-4xl gap-5 lg:grid-cols-[1fr_0.8fr]">
          <SkeletonWidget rows={4} />
          <SkeletonWidget rows={3} />
        </div>
      </LoadingRegion>
    )
  }
  if (!owner) return <><PageTitle eyebrow="Administrator workspace" title="Owner not found" /><Alert>{error || 'No owner account exists with that ID.'}</Alert><Link className="mt-4 inline-block text-sm font-semibold text-[#a95636]" to="/admin/users">Back to registered users</Link></>

  return (
    <>
      <PageTitle eyebrow="Administrator workspace" title="Owner account details" description="Review the submitted profile information and manage account access." action={<StatusPill tone={owner.accountStatus === 'suspended' ? 'red' : owner.approvalStatus === 'approved' ? 'green' : owner.approvalStatus === 'rejected' ? 'red' : 'amber'}>{owner.accountStatus === 'suspended' ? 'Suspended' : owner.approvalStatus}</StatusPill>} />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      {message && <div className="mb-4"><Alert type="success">{message}</Alert></div>}
      <div className="content-fade-in grid max-w-4xl gap-5 lg:grid-cols-[1fr_0.8fr]">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="font-bold text-slate-900">Submitted information</h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs font-semibold text-slate-500">Full name</dt><dd className="mt-1 text-sm font-medium text-slate-800">{owner.fullName}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Email</dt><dd className="mt-1 break-all text-sm font-medium text-slate-800">{owner.email}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Phone number</dt><dd className="mt-1 text-sm font-medium text-slate-800">{owner.phoneNumber || '—'}</dd></div>
            <div><dt className="text-xs font-semibold text-slate-500">Registered</dt><dd className="mt-1 text-sm font-medium text-slate-800">{getDate(owner.createdAt)}</dd></div>
            <div className="sm:col-span-2"><dt className="text-xs font-semibold text-slate-500">Account ID</dt><dd className="mt-1 break-all font-mono text-xs text-slate-600">{owner.uid}</dd></div>
            {owner.rejectionReason && <div className="sm:col-span-2"><dt className="text-xs font-semibold text-slate-500">Rejection reason</dt><dd className="mt-1 text-sm leading-6 text-slate-700">{owner.rejectionReason}</dd></div>}
          </dl>
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="font-bold text-slate-900">Account actions</h2>
          {owner.approvalStatus === 'pending' ? (
            <>
              <form className="mt-4 grid gap-4">
                <Field label="Rejection reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required if rejecting" maxLength={1000} hint="This reason is shown to the owner if their request is rejected." />
                <button type="button" onClick={() => void decide('approve')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60" disabled={busy}><Check size={16} /> Approve owner</button>
                <button type="button" onClick={() => void decide('reject')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60" disabled={busy}><X size={16} /> Reject request</button>
              </form>
              <button type="button" onClick={() => void handleSuspend()} className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-200 px-3.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60" disabled={busy}><ShieldAlert size={16} /> Suspend owner account</button>
            </>
          ) : owner.accountStatus !== 'suspended' ? (
            <div className="mt-4">
              <p className="text-sm leading-6 text-slate-500">Suspending this account revokes active sessions and prevents protected dashboard access.</p>
              <button onClick={() => void handleSuspend()} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg border border-rose-200 px-3.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60" disabled={busy}><ShieldAlert size={16} /> Suspend owner account</button>
            </div>
          ) : <p className="mt-4 text-sm text-slate-500">This owner account has been suspended.</p>}
        </section>
      </div>
    </>
  )
}
