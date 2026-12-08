import { useEffect, useState } from 'react'
import { Building2, CheckCircle2, Clock3, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Alert, ContentFadeIn, LoadingRegion, PageTitle, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonHeading, SkeletonParagraph, StatusPill } from '../../components/common/UI'
import { useAuth } from '../../contexts/AuthContext'
import {
  getOwnerFeaturedProperties,
  removeFeaturedPaymentProof,
  submitFeaturedPropertyPromotion,
  uploadFeaturedPaymentProof,
} from '../../services/featuredListings/featuredListingService'
import { getOwnerProperties } from '../../services/properties/propertyService'
import { getOwnerRooms } from '../../services/rooms/roomService'
import type { FeaturedPropertyDocument } from '../../types/featuredProperty'
import type { PropertyDocument } from '../../types/property'
import type { RoomDocument } from '../../types/room'
import { getAppErrorMessage } from '../../utils/validation'
import { toDate } from '../../services/supabase/helpers'
import { bankTransferDetails } from '../../constants/bankTransfer'

function formatListingDate(value: FeaturedPropertyDocument['expiresAt']): string {
  return toDate(value)?.toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' }) || '—'
}

function getLocalDateInputValue(date: Date): string {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 10)
}

function formatPromotionRange(startDate: string): string {
  const [year, month, day] = startDate.split('-').map(Number)
  const firstDay = new Date(year, month - 1, day)
  const lastDay = new Date(firstDay)
  lastDay.setDate(lastDay.getDate() + 6)
  const formatDate = (date: Date) => date.toLocaleDateString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  return `Promotion period: ${formatDate(firstDay)} – ${formatDate(lastDay)}`
}

export function FeaturedListingPage() {
  const { profile } = useAuth()
  const [rooms, setRooms] = useState<RoomDocument[]>([])
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [promotions, setPromotions] = useState<FeaturedPropertyDocument[]>([])
  const [activePropertyIds, setActivePropertyIds] = useState<string[]>([])
  const [scheduledPropertyIds, setScheduledPropertyIds] = useState<string[]>([])
  const [selectedPropertyId, setSelectedPropertyId] = useState('')
  const [selectedProofFile, setSelectedProofFile] = useState<File | null>(null)
  const [selectedStartDate, setSelectedStartDate] = useState('')
  const [selectedDateRange, setSelectedDateRange] = useState('')
  const [minimumStartDate] = useState(() => getLocalDateInputValue(new Date()))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [busyPropertyId, setBusyPropertyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!profile?.uid) return
    void Promise.all([
      getOwnerRooms(profile.uid),
      getOwnerProperties(profile.uid),
      getOwnerFeaturedProperties(profile.uid),
    ])
      .then(([roomItems, propertyItems, promotionItems]) => {
        setRooms(roomItems)
        setProperties(propertyItems)
        setPromotions(promotionItems)
        const now = Date.now()
        setActivePropertyIds(promotionItems
          .filter((promotion) => promotion.status === 'approved'
            && new Date(promotion.startsAt).getTime() <= now
            && promotion.expiresAt !== null
            && new Date(promotion.expiresAt).getTime() > now)
          .map((promotion) => promotion.propertyId))
        setScheduledPropertyIds(promotionItems
          .filter((promotion) => promotion.status === 'approved'
            && new Date(promotion.startsAt).getTime() > now
            && promotion.expiresAt !== null
            && new Date(promotion.expiresAt).getTime() > now)
          .map((promotion) => promotion.propertyId))
      })
      .catch((issue: unknown) => { setLoadError(true); setError(getAppErrorMessage(issue)) })
      .finally(() => setLoading(false))
  }, [profile?.uid])

  const eligibleRoomCounts = new Map<string, number>()
  for (const room of rooms) {
    if (!room.isActive || room.availableSpaces <= 0 || room.availabilityStatus !== 'available') continue
    eligibleRoomCounts.set(room.propertyId, (eligibleRoomCounts.get(room.propertyId) || 0) + 1)
  }
  const eligibleProperties = properties.filter((property) =>
    property.approvalStatus === 'approved' && Boolean(property.id && eligibleRoomCounts.has(property.id)),
  )
  const promotionByPropertyId = new Map(promotions.map((promotion) => [promotion.propertyId, promotion]))

  async function submitPayment(propertyId: string) {
    if (!profile?.uid) {
      setError('Sign in as the property owner to submit payment proof.')
      return
    }
    if (!selectedProofFile) {
      setError('Upload a screenshot of your bank transfer before submitting.')
      return
    }
    if (!selectedStartDate || selectedStartDate < getLocalDateInputValue(new Date())) {
      setError('Choose today or a future date for the promotion start.')
      return
    }
    setBusyPropertyId(propertyId)
    setError('')
    setMessage('')
    try {
      const proofPath = await uploadFeaturedPaymentProof(selectedProofFile, profile.uid)
      try {
        await submitFeaturedPropertyPromotion(propertyId, proofPath, selectedStartDate)
      } catch (issue) {
        try {
          await removeFeaturedPaymentProof(proofPath)
        } catch (cleanupIssue) {
          throw new Error(`${getAppErrorMessage(issue)} The uploaded screenshot could not be removed: ${getAppErrorMessage(cleanupIssue)}`)
        }
        throw issue
      }
      setSelectedPropertyId('')
      setSelectedProofFile(null)
      setSelectedStartDate('')
      setSelectedDateRange('')
      setMessage('Payment proof submitted. After approval, your property will be promoted for 7 days starting on your selected date. If that date has passed, the 7 days start when approved.')
      try {
        setPromotions(await getOwnerFeaturedProperties(profile.uid))
      } catch (issue) {
        setError(`Your payment proof was submitted, but the property status could not be refreshed. ${getAppErrorMessage(issue)}`)
      }
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusyPropertyId('')
    }
  }

  if (!profile || profile.role !== 'owner') return <Alert>Only boarding owners can request property promotions.</Alert>

  return (
    <>
      <PageTitle
        eyebrow="Owner workspace"
        title="Promote a property"
        description="Promote your property card so students see it before standard listings in search."
        action={<StatusPill tone="blue">LKR 200 · 7 days</StatusPill>}
      />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {message && <div className="mb-5"><Alert type="success">{message}</Alert></div>}

      <section className="mb-6 rounded-2xl border border-[#eee4d8] bg-white p-6 sm:p-8">
        <div className="flex items-center gap-2 text-[#a95636]"><Sparkles size={20} /><h2 className="text-lg font-bold">How property promotion works</h2></div>
        <ol className="mt-4 grid gap-2 text-sm leading-6 text-slate-600 sm:grid-cols-2">
          <li>1. Choose an eligible property and select Promote property.</li>
          <li>2. Transfer LKR 200 using the bank details shown for that property.</li>
          <li>3. Choose a start date and upload your transfer screenshot.</li>
          <li>4. After administrator approval, the property card is promoted for 7 days.</li>
        </ol>
      </section>

      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Choose a property to promote</h2>
        <span className="text-sm text-slate-500">LKR 200 per property · 7 days</span>
      </div>
      {loading ? (
        <LoadingRegion label="Loading your properties" className="grid gap-4">
          {[1, 2, 3].map((item) => (
            <article key={item} aria-hidden="true" className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-3"><SkeletonBlock className="h-3 w-44 rounded-full" /><SkeletonHeading className="h-5 w-56 max-w-full" /><SkeletonBlock className="h-3 w-2/3 rounded-full" /></div>
                <SkeletonBlock className="h-10 w-36 rounded-full" />
              </div>
              <SkeletonParagraph lines={2} className="mt-4 max-w-xl" />
            </article>
          ))}
        </LoadingRegion>
      ) : loadError ? null : eligibleProperties.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Building2 className="mx-auto text-slate-400" size={30} />
          <h3 className="mt-3 font-bold text-slate-900">No eligible properties yet</h3>
          <p className="mt-2 text-sm text-slate-500">Add an active room with available spaces to an approved property before promoting it.</p>
          <Link to="/owner/rooms" className={`${secondaryButtonClass} mt-4`}>Manage rooms</Link>
        </div>
      ) : (
        <ContentFadeIn className="grid gap-4">
          {eligibleProperties.map((property) => {
            const propertyId = property.id || ''
            const promotion = promotionByPropertyId.get(propertyId)
            const active = activePropertyIds.includes(propertyId)
            const scheduled = scheduledPropertyIds.includes(propertyId)
            const pending = promotion?.status === 'pending'
            return (
              <article key={propertyId} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#a95636]">{property.location.city} · {eligibleRoomCounts.get(propertyId)} available room{eligibleRoomCounts.get(propertyId) === 1 ? '' : 's'}</p>
                    <h3 className="mt-1 font-bold text-slate-900">{property.propertyName}</h3>
                    <p className="mt-1 text-sm text-slate-500">{property.location.address}</p>
                    {active && <p className="mt-1 text-xs text-emerald-700">Property promotion active until {formatListingDate(promotion?.expiresAt ?? null)}.</p>}
                    {scheduled && promotion && <p className="mt-1 text-xs text-[#a95636]">Property promotion scheduled to start {formatListingDate(promotion.startsAt)}.</p>}
                    {pending && <p className="mt-1 text-xs text-amber-700">Payment proof submitted; waiting for administrator approval.</p>}
                    {promotion?.status === 'rejected' && promotion.rejectionReason && <p className="mt-1 text-xs text-rose-700">{promotion.rejectionReason}</p>}
                  </div>
                  {active ? (
                    <StatusPill tone="green"><CheckCircle2 className="mr-1 inline" size={14} /> Promotion active</StatusPill>
                  ) : pending ? (
                    <StatusPill tone="amber"><Clock3 className="mr-1 inline" size={14} /> Awaiting review</StatusPill>
                  ) : scheduled ? (
                    <StatusPill tone="blue"><Clock3 className="mr-1 inline" size={14} /> Scheduled</StatusPill>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setError('')
                        setSelectedProofFile(null)
                        setSelectedStartDate('')
                        setSelectedDateRange('')
                        setSelectedPropertyId((current) => current === propertyId ? '' : propertyId)
                      }}
                      className={primaryButtonClass}
                    >
                      {selectedPropertyId === propertyId ? 'Close' : 'Promote property'}
                    </button>
                  )}
                </div>
                {selectedPropertyId === propertyId && (
                  <div className="mt-5 grid gap-5 rounded-xl bg-slate-50 p-5 md:grid-cols-2">
                    <div className="text-sm">
                      <h4 className="font-bold text-slate-900">Bank transfer details</h4>
                      <p className="mt-1 text-slate-500">Transfer LKR 200 to promote this property for 7 days.</p>
                      <dl className="mt-4 grid gap-2">
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Bank</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.bank}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Account name</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.accountName}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Account number</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.accountNumber}</dd></div>
                        <div className="flex justify-between gap-4"><dt className="text-slate-500">Branch</dt><dd className="font-semibold text-slate-800">{bankTransferDetails.branch}</dd></div>
                        <div className="border-t border-slate-200 pt-2"><dt className="text-slate-500">Transfer reference</dt><dd className="mt-1 font-semibold text-slate-800">Include your boarding name</dd></div>
                      </dl>
                    </div>
                    <div>
                      <label htmlFor={`promotion-start-${propertyId}`} className="block text-sm font-bold text-slate-900">Choose promotion start date</label>
                      <p className="mt-1 text-sm leading-6 text-slate-500">If approval comes after your chosen date, your full 7-day period starts when approved.</p>
                      <input
                        id={`promotion-start-${propertyId}`}
                        type="date"
                        value={selectedStartDate}
                        min={minimumStartDate}
                        onChange={(event) => {
                          const startDate = event.currentTarget.value
                          setSelectedStartDate(startDate)
                          setSelectedDateRange(startDate ? formatPromotionRange(startDate) : '')
                          setError('')
                        }}
                        required
                        className="mt-3 h-11 w-full rounded-lg border border-[#e8e1d8] bg-white px-3 text-sm text-slate-700 focus:border-[#d36a45] focus:outline-none focus:ring-4 focus:ring-[#d36a45]/15"
                      />
                      {selectedDateRange && <p className="mt-2 text-sm font-semibold text-[#a95636]" role="status">{selectedDateRange}</p>}
                      <label htmlFor={`payment-proof-${propertyId}`} className="mt-4 block text-sm font-bold text-slate-900">Upload transfer screenshot</label>
                      <p className="mt-1 text-sm leading-6 text-slate-500">Upload a clear image of your payment confirmation. JPEG, PNG or WebP, up to 5 MB.</p>
                      <input
                        id={`payment-proof-${propertyId}`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) => {
                          setSelectedProofFile(event.currentTarget.files?.[0] ?? null)
                          setError('')
                        }}
                        className="mt-3 block w-full rounded-lg border border-[#e8e1d8] bg-white p-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#fff0e6] file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[#a95636]"
                      />
                      {selectedProofFile && <p className="mt-2 text-xs text-slate-500">Selected: {selectedProofFile.name}</p>}
                      <button
                        type="button"
                        onClick={() => void submitPayment(propertyId)}
                        disabled={!selectedProofFile || !selectedStartDate || busyPropertyId === propertyId}
                        className={`${primaryButtonClass} mt-4 w-full`}
                      >
                        {busyPropertyId === propertyId ? 'Uploading proof…' : 'Submit payment proof'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </ContentFadeIn>
      )}
    </>
  )
}
