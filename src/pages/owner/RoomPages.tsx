import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Building2, Eye, Filter, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ChoiceGroup } from '../../components/forms/ChoiceGroup'
import { Alert, Field, LoadingRegion, PageTitle, PageTitleSkeleton, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonForm, SkeletonHeading, SkeletonImage, SkeletonParagraph, SkeletonStat, StatusPill } from '../../components/common/UI'
import { PropertyPlaceholder } from '../../components/properties/PropertyPlaceholder'
import { useAuth } from '../../contexts/AuthContext'
import { getOwnerProperties } from '../../services/properties/propertyService'
import {
  calculateAvailableSpaces,
  calculateAvailabilityStatus,
  createRoom,
  deleteRoom,
  getOwnerRoom,
  getOwnerRooms,
  updateRoom,
} from '../../services/rooms/roomService'
import { uploadPropertyImages } from '../../services/storage/storageService'
import type { PropertyDocument } from '../../types/property'
import type { RoomAvailabilityStatus, RoomDocument, RoomFacility, RoomGenderPolicy, RoomInput, RoomType, SharingArrangement } from '../../types/room'
import { getAppErrorMessage } from '../../utils/validation'
import { calculateFinancialBreakdown } from '../../utils/financial'

const roomTypeOptions: Array<{ value: RoomType; label: string }> = [
  { value: 'single', label: 'Single room' },
  { value: 'double', label: 'Double room' },
  { value: 'triple', label: 'Triple room' },
  { value: 'shared', label: 'Shared room' },
  { value: 'other', label: 'Other' },
]

const genderOptions: Array<{ value: RoomGenderPolicy; label: string }> = [
  { value: 'boys', label: 'Boys only' },
  { value: 'girls', label: 'Girls only' },
  { value: 'mixed', label: 'Mixed' },
]

const sharingOptions: Array<{ value: SharingArrangement; label: string }> = [
  { value: 'private', label: 'Private room' },
  { value: 'shared', label: 'Shared room' },
  { value: 'separate_beds', label: 'Separate beds' },
  { value: 'other', label: 'Other' },
]

const facilityOptions: Array<{ value: RoomFacility; label: string }> = [
  { value: 'bed', label: 'Bed' },
  { value: 'mattress', label: 'Mattress' },
  { value: 'wardrobe', label: 'Wardrobe' },
  { value: 'study_table', label: 'Study table' },
  { value: 'chair', label: 'Chair' },
  { value: 'air_conditioning', label: 'Air conditioning' },
  { value: 'fan', label: 'Fan' },
  { value: 'attached_bathroom', label: 'Attached bathroom' },
  { value: 'shared_bathroom', label: 'Shared bathroom' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'balcony', label: 'Balcony' },
  { value: 'other', label: 'Other' },
]

const availabilityOptions: Array<{ value: RoomAvailabilityStatus; label: string }> = [
  { value: 'available', label: 'Available' },
  { value: 'occupied', label: 'Occupied' },
  { value: 'temporarily_unavailable', label: 'Temporarily unavailable' },
]

type RoomFormValues = Omit<RoomInput,
  'monthlyPrice' | 'advancePayment' | 'maximumOccupants' | 'currentOccupants' |
  'imageUrl' | 'advanceMonthsRequired' | 'grossAdvanceRent' |
  'commissionAgreementVersion' | 'commissionAgreementAcceptedAt'
> & {
  monthlyPrice: string
  advancePayment: string
  maximumOccupants: string
  currentOccupants: string
  imageUrl: string | null
  advanceMonthsRequired: number
  commissionAgreement: boolean
}

const initialForm: RoomFormValues = {
  propertyId: '',
  roomName: '',
  roomType: 'single',
  monthlyPrice: '',
  advancePayment: '',
  advanceMonthsRequired: 1,
  additionalPaymentConditions: '',
  commissionAgreement: false,
  utilitiesIncluded: false,
  maximumOccupants: '',
  currentOccupants: '',
  genderPolicy: 'mixed',
  sharingArrangement: 'private',
  facilities: [],
  imageUrl: null,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeNumericDraftValue(value: unknown): value is number | string {
  if (typeof value !== 'number' && typeof value !== 'string') return false
  return value === '' || (Number.isFinite(Number(value)) && Number(value) >= 0)
}

function priceDraftValue(value: number | string): string {
  return typeof value === 'number' && value === 0 ? '' : String(value)
}

function occupancyDraftValue(value: number | string, defaultValue: number): string {
  return typeof value === 'number' && value === defaultValue ? '' : String(value)
}

function normalizePriceInput(value: string): string {
  return value.replace(/^0+(?=\d)/, '')
}

function isRoomType(value: unknown): value is RoomType {
  return roomTypeOptions.some((option) => option.value === value)
}

function isRoomGenderPolicy(value: unknown): value is RoomGenderPolicy {
  return genderOptions.some((option) => option.value === value)
}

function isSharingArrangement(value: unknown): value is SharingArrangement {
  return sharingOptions.some((option) => option.value === value)
}

function isRoomFacility(value: unknown): value is RoomFacility {
  return facilityOptions.some((option) => option.value === value)
}

function parseRoomForm(value: unknown): RoomFormValues | null {
  if (!isRecord(value)
    || typeof value.propertyId !== 'string'
    || typeof value.roomName !== 'string'
    || !isRoomType(value.roomType)
    || !isNonNegativeNumericDraftValue(value.monthlyPrice)
    || !isNonNegativeNumericDraftValue(value.advancePayment)
    || !Number.isInteger(value.advanceMonthsRequired)
    || typeof value.additionalPaymentConditions !== 'string'
    || typeof value.commissionAgreement !== 'boolean'
    || typeof value.utilitiesIncluded !== 'boolean'
    || !isNonNegativeNumericDraftValue(value.maximumOccupants)
    || !isNonNegativeNumericDraftValue(value.currentOccupants)
    || !isRoomGenderPolicy(value.genderPolicy)
    || !isSharingArrangement(value.sharingArrangement)
    || !Array.isArray(value.facilities)
    || !value.facilities.every(isRoomFacility)
    || (value.imageUrl !== undefined && value.imageUrl !== null && typeof value.imageUrl !== 'string')) {
    return null
  }
  return {
    propertyId: value.propertyId,
    roomName: value.roomName,
    roomType: value.roomType,
    monthlyPrice: priceDraftValue(value.monthlyPrice),
    advancePayment: priceDraftValue(value.advancePayment),
    advanceMonthsRequired: value.advanceMonthsRequired as number,
    additionalPaymentConditions: value.additionalPaymentConditions,
    commissionAgreement: value.commissionAgreement,
    utilitiesIncluded: value.utilitiesIncluded,
    maximumOccupants: occupancyDraftValue(value.maximumOccupants, 1),
    currentOccupants: occupancyDraftValue(value.currentOccupants, 0),
    genderPolicy: value.genderPolicy,
    sharingArrangement: value.sharingArrangement,
    facilities: value.facilities,
    imageUrl: typeof value.imageUrl === 'string' ? value.imageUrl : null,
  }
}

function roomDraftKey(ownerId: string): string {
  return `boardmate:owner-room-draft:${ownerId}`
}

function restoreRoomDraft(ownerId: string): { form: RoomFormValues; temporarilyUnavailable: boolean; warning: string } {
  try {
    const savedDraft = sessionStorage.getItem(roomDraftKey(ownerId))
    if (!savedDraft) return { form: initialForm, temporarilyUnavailable: false, warning: '' }
    const parsed: unknown = JSON.parse(savedDraft)
    if (!isRecord(parsed) || typeof parsed.temporarilyUnavailable !== 'boolean') {
      return { form: initialForm, temporarilyUnavailable: false, warning: 'The saved room draft could not be restored.' }
    }
    const form = parseRoomForm(parsed.form)
    if (!form) return { form: initialForm, temporarilyUnavailable: false, warning: 'The saved room draft could not be restored.' }
    return {
      form,
      temporarilyUnavailable: parsed.temporarilyUnavailable,
      warning: '',
    }
  } catch {
    return {
      form: initialForm,
      temporarilyUnavailable: false,
      warning: 'Automatic room draft saving is unavailable in this browser tab.',
    }
  }
}

const statusTone: Record<RoomAvailabilityStatus, 'green' | 'amber' | 'red' | 'slate'> = {
  available: 'green',
  occupied: 'red',
  temporarily_unavailable: 'slate',
}

function statusLabel(status: RoomAvailabilityStatus): string {
  return availabilityOptions.find((option) => option.value === status)?.label || status
}

function roomTypeLabel(type: RoomType): string {
  return roomTypeOptions.find((option) => option.value === type)?.label || type
}

function formatPrice(value: number): string {
  return `LKR ${value.toLocaleString('en-LK')}`
}

function formatRoomTimestamp(room: RoomDocument): string {
  const timestamp = room.updatedAt || room.createdAt
  return timestamp ? new Date(timestamp).toLocaleDateString('en-LK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }) : 'Recently'
}

function isNewRoom(room: RoomDocument): boolean {
  const created = room.createdAt ? new Date(room.createdAt) : null
  if (!created) return false
  return Date.now() - created.getTime() <= 7 * 24 * 60 * 60 * 1000
}

function ownerOnly(profile: ReturnType<typeof useAuth>['profile']): boolean {
  return Boolean(profile?.role === 'owner' && profile.approvalStatus === 'approved' && profile.accountStatus === 'active')
}

function RoomStats({ rooms }: { rooms: RoomDocument[] }) {
  const stats = [
    { label: 'Total rooms', value: rooms.length, tone: 'text-slate-900' },
    { label: 'Available', value: rooms.filter((room) => room.availabilityStatus === 'available').length, tone: 'text-emerald-600' },
    { label: 'Occupied', value: rooms.filter((room) => room.availabilityStatus === 'occupied').length, tone: 'text-rose-600' },
    { label: 'Temporarily unavailable', value: rooms.filter((room) => room.availabilityStatus === 'temporarily_unavailable').length, tone: 'text-slate-600' },
  ]
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">{stat.label}</p>
          <p className={`mt-3 text-3xl font-bold ${stat.tone}`}>{stat.value}</p>
        </div>
      ))}
    </div>
  )
}

export function OwnerRoomsPage() {
  const { profile } = useAuth()
  const location = useLocation()
  const [rooms, setRooms] = useState<RoomDocument[]>([])
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [propertyFilter, setPropertyFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [genderFilter, setGenderFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const successMessage = (location.state as { message?: string } | null)?.message || ''
  const draftCleanupWarning = (location.state as { draftCleanupWarning?: boolean } | null)?.draftCleanupWarning === true

  useEffect(() => {
    if (!profile?.uid) return
    void Promise.all([getOwnerRooms(profile.uid), getOwnerProperties(profile.uid)])
      .then(([roomItems, propertyItems]) => {
        setRooms(roomItems)
        setProperties(propertyItems)
      })
      .catch((issue: unknown) => { setLoadFailed(true); setError(getAppErrorMessage(issue)) })
      .finally(() => setLoading(false))
  }, [profile?.uid])

  const propertyNames = useMemo(() => new Map(properties.map((property) => [property.id, property.propertyName])), [properties])
  const filteredRooms = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return rooms.filter((room) => {
      const propertyName = propertyNames.get(room.propertyId) || ''
      return (!normalizedSearch || `${room.roomName} ${propertyName}`.toLowerCase().includes(normalizedSearch))
        && (!propertyFilter || room.propertyId === propertyFilter)
        && (!typeFilter || room.roomType === typeFilter)
        && (!genderFilter || room.genderPolicy === genderFilter)
        && (!statusFilter || room.availabilityStatus === statusFilter)
    })
  }, [genderFilter, propertyFilter, propertyNames, rooms, search, statusFilter, typeFilter])

  async function removeRoom(room: RoomDocument) {
    if (!room.id || !window.confirm(`Delete ${room.roomName}? This cannot be undone.`)) return
    setError('')
    try {
      await deleteRoom(room.id)
      setRooms((current) => current.filter((item) => item.id !== room.id))
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  if (!ownerOnly(profile)) return <Alert>Only approved and active owners can manage rooms.</Alert>

  return (
    <>
      <PageTitle eyebrow="Owner workspace" title="Room management" description="Register rooms and keep availability information accurate for students." action={<Link to="/owner/rooms/new" className={primaryButtonClass}><Plus size={16} /> Add room</Link>} />
      {successMessage && <div className="mb-5"><Alert type="success">{successMessage}</Alert></div>}
      {draftCleanupWarning && <div className="mb-5"><Alert>We couldn’t clear the saved room draft. It may reappear when you register another room.</Alert></div>}
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {loading ? (
        <LoadingRegion label="Loading room statistics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((item) => <SkeletonStat key={item} />)}
        </LoadingRegion>
      ) : loadFailed ? null : <RoomStats rooms={rooms} />}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1"><Search className="absolute left-3 top-3 size-4 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search rooms or properties" className="h-10 w-full rounded-lg border border-[#e8e1d8] pl-9 pr-3 text-sm outline-none focus:border-[#d36a45]" /></div>
          <Filter size={17} className="text-slate-400" />
          <select value={propertyFilter} onChange={(event) => setPropertyFilter(event.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm"><option value="">All properties</option>{properties.map((property) => <option key={property.id} value={property.id}>{property.propertyName}</option>)}</select>
          <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm"><option value="">All room types</option>{roomTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
          <select value={genderFilter} onChange={(event) => setGenderFilter(event.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm"><option value="">All policies</option>{genderOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-10 rounded-lg border border-slate-200 px-3 text-sm"><option value="">All statuses</option>{availabilityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        </div>
      </section>
      {loading ? (
        <LoadingRegion label="Loading your rooms" className="mt-6 grid gap-4 lg:grid-cols-2">
          {[1, 2, 3, 4].map((item) => (
            <article key={item} aria-hidden="true" className="rounded-2xl border border-slate-200 bg-white p-5">
              <SkeletonImage className="mb-4 h-40 w-full rounded-xl" />
              <div className="flex items-start justify-between gap-3"><div className="flex-1 space-y-3"><SkeletonHeading className="h-5 w-2/3" /><SkeletonBlock className="h-3 w-1/2 rounded-full" /></div><SkeletonBlock className="h-6 w-24 rounded-full" /></div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((field) => <SkeletonBlock key={field} className="h-10 rounded-lg" />)}</div>
              <SkeletonParagraph lines={1} className="mt-4" />
              <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4"><SkeletonBlock className="h-9 w-20 rounded-lg" /><SkeletonBlock className="h-9 w-20 rounded-lg" /></div>
            </article>
          ))}
        </LoadingRegion>
      ) : loadFailed ? null : filteredRooms.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Building2 className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-4 text-xl font-bold text-slate-900">{rooms.length ? 'No rooms match your filters' : 'No rooms registered yet'}</h2>
          <p className="mt-2 text-sm text-slate-500">{rooms.length ? 'Try changing the search or filters.' : 'Add your first room to start managing availability.'}</p>
          {!rooms.length && <Link to="/owner/rooms/new" className={`${primaryButtonClass} mt-5`}><Plus size={16} /> Add room</Link>}
        </div>
      ) : (
        <div className="content-fade-in mt-6 grid gap-4 lg:grid-cols-2">
          {filteredRooms.map((room) => (
            <article key={room.id} className="rounded-2xl border border-slate-200 bg-white p-5">
              {room.imageUrl && <PropertyPlaceholder imageUrl={room.imageUrl} alt={`${room.roomName} room`} className="mb-4 h-40 w-full" />}
              <div className="flex items-start justify-between gap-3">
                <div><h2 className="text-lg font-bold text-slate-900">{room.roomName}</h2><p className="mt-1 text-sm text-slate-500">{propertyNames.get(room.propertyId) || 'Unknown property'} · {roomTypeLabel(room.roomType)}</p></div>
                <StatusPill tone={statusTone[room.availabilityStatus]}>{statusLabel(room.availabilityStatus)}</StatusPill>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <div><p className="text-xs text-slate-500">Monthly rent</p><p className="mt-1 font-semibold">{formatPrice(room.monthlyPrice)}</p></div>
                <div><p className="text-xs text-slate-500">Capacity</p><p className="mt-1 font-semibold">{room.maximumOccupants}</p></div>
                <div><p className="text-xs text-slate-500">Available spaces</p><p className="mt-1 font-semibold">{room.availableSpaces}</p></div>
                <div><p className="text-xs text-slate-500">Occupants</p><p className="mt-1 font-semibold">{room.currentOccupants}</p></div>
                <div><p className="text-xs text-slate-500">Gender</p><p className="mt-1 font-semibold capitalize">{room.genderPolicy}</p></div>
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                {isNewRoom(room) && <StatusPill tone="blue">New room</StatusPill>}
                <span className="text-xs text-slate-500">Last updated: {formatRoomTimestamp(room)}</span>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <Link to={`/owner/rooms/${room.id}`} className={`${secondaryButtonClass} min-h-9 px-3 py-1.5 text-xs`}><Eye size={14} /> View</Link>
                <Link to={`/owner/rooms/${room.id}/edit`} className={`${secondaryButtonClass} min-h-9 px-3 py-1.5 text-xs`}><Pencil size={14} /> Edit</Link>
                <button type="button" onClick={() => void removeRoom(room)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"><Trash2 size={14} /> Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}

export function RoomFormPage() {
  const { profile } = useAuth()
  const { roomId } = useParams()
  const navigate = useNavigate()
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [form, setForm] = useState<RoomFormValues>(initialForm)
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null)
  const [temporarilyUnavailable, setTemporarilyUnavailable] = useState(false)
  const [draftReady, setDraftReady] = useState(false)
  const [draftWarning, setDraftWarning] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [commissionAgreementError, setCommissionAgreementError] = useState('')
  const commissionAgreementRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!profile?.uid) return
    setLoading(true)
    setSelectedPhoto(null)
    if (roomId) {
      setDraftReady(false)
      setDraftWarning('')
    } else {
      const draft = restoreRoomDraft(profile.uid)
      setForm(draft.form)
      setTemporarilyUnavailable(draft.temporarilyUnavailable)
      setDraftWarning(draft.warning)
      setDraftReady(true)
    }
    void Promise.all([getOwnerProperties(profile.uid), roomId ? getOwnerRoom(roomId, profile.uid) : Promise.resolve(null)])
      .then(([propertyItems, room]) => {
        setProperties(propertyItems)
        if (room) {
          setForm({
            propertyId: room.propertyId,
            roomName: room.roomName,
            roomType: room.roomType,
            monthlyPrice: String(room.monthlyPrice),
            advancePayment: String(room.advancePayment),
            advanceMonthsRequired: room.advanceMonthsRequired,
            additionalPaymentConditions: room.additionalPaymentConditions,
            commissionAgreement: Boolean(room.commissionAgreementAcceptedAt),
            utilitiesIncluded: room.utilitiesIncluded,
            maximumOccupants: String(room.maximumOccupants),
            currentOccupants: String(room.currentOccupants),
            genderPolicy: room.genderPolicy,
            sharingArrangement: room.sharingArrangement,
            facilities: room.facilities,
            imageUrl: room.imageUrl ?? null,
          })
          setTemporarilyUnavailable(room.availabilityStatus === 'temporarily_unavailable')
        } else if (roomId) {
          setError('Room not found or you do not have permission to edit it.')
        }
      })
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setLoading(false))
  }, [profile?.uid, roomId])

  useEffect(() => {
    if (roomId || !draftReady || !profile?.uid) return
    try {
      sessionStorage.setItem(roomDraftKey(profile.uid), JSON.stringify({ form, temporarilyUnavailable }))
      setDraftWarning('')
    } catch {
      setDraftWarning('Automatic room draft saving is unavailable in this browser tab.')
    }
  }, [draftReady, form, profile?.uid, roomId, temporarilyUnavailable])

  function updateField<K extends keyof RoomFormValues>(key: K, value: RoomFormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }))
    setError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    if (!form.commissionAgreement) {
      setSubmitting(false)
      setCommissionAgreementError('Please agree to the commission terms before submitting.')
      commissionAgreementRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      commissionAgreementRef.current?.focus({ preventScroll: true })
      return
    }
    const monthlyRent = Number(form.monthlyPrice)
    if (!Number.isFinite(monthlyRent) || monthlyRent < 0) {
      setSubmitting(false)
      setError('Enter a valid monthly rent.')
      return
    }
    const breakdown = calculateFinancialBreakdown({
      monthlyRent,
      advanceMonths: form.advanceMonthsRequired,
    })
    const roomInput: RoomInput = {
      ...form,
      monthlyPrice: monthlyRent,
      advancePayment: breakdown.grossAdvanceRent,
      advanceMonthsRequired: form.advanceMonthsRequired,
      maximumOccupants: Number(form.maximumOccupants),
      currentOccupants: Number(form.currentOccupants),
      imageUrl: form.imageUrl,
    }
    const action = (async () => {
      if (selectedPhoto) {
        if (!profile?.uid) throw new Error('You must be signed in to upload a room photo.')
        const [imageUrl] = await uploadPropertyImages([selectedPhoto], profile.uid)
        if (!imageUrl) throw new Error('The room photo upload did not return an image URL.')
        roomInput.imageUrl = imageUrl
      }
      if (roomId) return updateRoom(roomId, roomInput, temporarilyUnavailable)
      return createRoom(roomInput)
    })()
    void action.then(() => {
      let draftCleanupWarning = false
      if (!roomId && profile?.uid) {
        try {
          sessionStorage.removeItem(roomDraftKey(profile.uid))
        } catch {
          draftCleanupWarning = true
        }
      }
      navigate('/owner/rooms', {
        state: {
          message: roomId ? 'Room updated successfully.' : 'Room registered successfully.',
          draftCleanupWarning,
        },
      })
    }).catch((issue: unknown) => setError(getAppErrorMessage(issue))).finally(() => setSubmitting(false))
  }

  if (!ownerOnly(profile)) return <Alert>Only approved and active owners can manage rooms.</Alert>
  if (loading) {
    return (
      <>
        <PageTitle eyebrow="Owner workspace" title={roomId ? 'Edit room' : 'Register a room'} description="Keep pricing, capacity and room availability information accurate." />
        <LoadingRegion label="Loading room form">
          <SkeletonForm fields={6} className="mx-auto max-w-4xl" />
        </LoadingRegion>
      </>
    )
  }

  const capacityEntered = form.maximumOccupants !== ''
  const maximumOccupants = Number(form.maximumOccupants)
  const currentOccupants = Number(form.currentOccupants)
  const availableSpaces = capacityEntered ? calculateAvailableSpaces(maximumOccupants, currentOccupants) : null
  const calculatedStatus = capacityEntered ? calculateAvailabilityStatus(maximumOccupants, currentOccupants, temporarilyUnavailable) : null
  const preview = form.monthlyPrice !== '' && form.advanceMonthsRequired >= 1
    ? calculateFinancialBreakdown({
        monthlyRent: Number(form.monthlyPrice),
        advanceMonths: form.advanceMonthsRequired,
      })
    : null
  return (
    <>
      <PageTitle eyebrow="Owner workspace" title={roomId ? 'Edit room' : 'Register a room'} description="Keep pricing, capacity and room availability information accurate." />
      <form onSubmit={submit} className="mx-auto grid max-w-4xl gap-6">
        {draftWarning && <Alert>{draftWarning}</Alert>}
        {error && <Alert>{error}</Alert>}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Basic information</h2>
          <div className="mt-5 grid gap-5">
            <div className="grid gap-1.5"><label className="text-sm font-semibold text-slate-700">Boarding property</label><select required value={form.propertyId} onChange={(event) => updateField('propertyId', event.target.value)} className="h-11 rounded-lg border border-slate-200 px-3 text-sm"><option value="">Select a property</option>{properties.map((property) => <option key={property.id} value={property.id}>{property.propertyName}</option>)}</select></div>
            <Field label="Room name or number" value={form.roomName} onChange={(event) => updateField('roomName', event.target.value)} required maxLength={100} />
            <ChoiceGroup label="Room type" value={form.roomType} options={roomTypeOptions} onChange={(value) => updateField('roomType', value)} />
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Pricing</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-3">
            <Field label="Monthly rent (LKR)" type="number" min="0" step="1" value={form.monthlyPrice} onChange={(event) => updateField('monthlyPrice', normalizePriceInput(event.target.value))} required />
            <div className="grid gap-1.5">
              <label className="text-sm font-semibold text-slate-700">Required advance period</label>
              <select value={form.advanceMonthsRequired} onChange={(event) => updateField('advanceMonthsRequired', Number(event.target.value))} className="h-11 rounded-lg border border-slate-200 px-3 text-sm">
                {[1, 3, 4, 5, 6].map((months) => <option key={months} value={months}>{months === 1 ? '1 month (monthly payment)' : `${months} months upfront`}</option>)}
              </select>
            </div>
          </div>
          <label className="mt-5 grid gap-1.5 text-sm font-semibold text-slate-700">
            Additional rental payment conditions
            <textarea value={form.additionalPaymentConditions} onChange={(event) => updateField('additionalPaymentConditions', event.target.value)} maxLength={1000} className="min-h-[90px] rounded-lg border border-[#e8e1d8] px-3.5 py-3 text-sm font-normal outline-none focus:border-[#d36a45]" placeholder="Example: utilities due separately at the end of each month." />
          </label>
          {preview && (
            <div className="mt-5 grid gap-3 rounded-xl bg-[#fff8f1] p-4 text-sm sm:grid-cols-2">
              <p className="text-slate-600">Gross advance rent <strong className="ml-1 text-slate-900">LKR {preview.grossAdvanceRent.toLocaleString('en-LK')}</strong></p>
              <p className="text-slate-600">BoardMate commission (10%) <strong className="ml-1 text-slate-900">LKR {preview.commissionAmount.toLocaleString('en-LK')}</strong></p>
              <p className="text-slate-600">Net owner amount <strong className="ml-1 text-slate-900">LKR {preview.netOwnerAmount.toLocaleString('en-LK')}</strong></p>
              <p className="text-slate-600">Student total <strong className="ml-1 text-slate-900">LKR {preview.studentTotalPayment.toLocaleString('en-LK')}</strong></p>
            </div>
          )}
          <div className="mt-5">
            <label className={`flex items-start gap-3 rounded-xl border p-4 text-sm text-amber-950 ${commissionAgreementError ? 'border-rose-300 bg-rose-50' : 'border-amber-200 bg-amber-50'}`}>
              <input
                ref={commissionAgreementRef}
                type="checkbox"
                checked={form.commissionAgreement}
                aria-invalid={Boolean(commissionAgreementError)}
                aria-describedby={commissionAgreementError ? 'commission-agreement-error' : undefined}
                onChange={(event) => {
                  updateField('commissionAgreement', event.target.checked)
                  if (event.target.checked) setCommissionAgreementError('')
                }}
                className="mt-0.5 size-4 accent-[#c85d3b]"
              />
              <span>I agree to BoardMate's 10% commission, calculated once from one month's rent and deducted from my advance rent settlement. Version 1.0.</span>
            </label>
            {commissionAgreementError && <p id="commission-agreement-error" role="alert" className="mt-2 text-sm font-medium text-rose-700">{commissionAgreementError}</p>}
          </div>
          <label className="mt-5 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.utilitiesIncluded} onChange={(event) => updateField('utilitiesIncluded', event.target.checked)} className="size-4 accent-[#c85d3b]" /> Utility bills are included in the monthly rent</label>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Capacity and occupancy</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-3">
            <Field label="Maximum occupants" type="number" min="1" step="1" value={form.maximumOccupants} onChange={(event) => updateField('maximumOccupants', normalizePriceInput(event.target.value))} required />
            <Field label="Current occupants" type="number" min="0" max={form.maximumOccupants} step="1" value={form.currentOccupants} onChange={(event) => updateField('currentOccupants', normalizePriceInput(event.target.value))} required />
            <div className="grid gap-1.5"><label className="text-sm font-semibold text-slate-700">Available spaces</label><div className={`flex h-11 items-center rounded-lg border px-3.5 text-sm font-semibold ${availableSpaces !== null && availableSpaces < 0 ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-slate-200 bg-slate-50 text-slate-800'}`}>{availableSpaces ?? '—'}</div></div>
          </div>
          <p className="mt-3 text-xs text-slate-500">{calculatedStatus ? `Availability is calculated automatically: ${calculatedStatus === 'temporarily_unavailable' ? 'temporarily unavailable' : statusLabel(calculatedStatus)}.` : 'Enter the maximum occupants to calculate availability.'}</p>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Gender and sharing policy</h2>
          <div className="mt-5 grid gap-6"><ChoiceGroup label="Gender policy" value={form.genderPolicy} options={genderOptions} onChange={(value) => updateField('genderPolicy', value)} /><ChoiceGroup label="Sharing arrangement" value={form.sharingArrangement} options={sharingOptions} onChange={(value) => updateField('sharingArrangement', value)} /></div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Room facilities</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {facilityOptions.map((facility) => <label key={facility.value} className="flex items-center gap-2 rounded-lg border border-[#e8e1d8] px-3 py-2.5 text-sm text-slate-700"><input type="checkbox" checked={form.facilities.includes(facility.value)} onChange={() => updateField('facilities', form.facilities.includes(facility.value) ? form.facilities.filter((item) => item !== facility.value) : [...form.facilities, facility.value])} className="size-4 rounded accent-[#c85d3b]" /> {facility.label}</label>)}
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Room photo</h2>
          <p className="mt-1 text-sm text-slate-500">Upload one JPEG, PNG, or WebP photo, up to 5 MB. Re-select the file if you refresh the form.</p>
          {selectedPhoto ? (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
              <span className="min-w-0 truncate text-sm text-slate-700">{selectedPhoto.name}</span>
              <button type="button" disabled={submitting} onClick={() => setSelectedPhoto(null)} className="shrink-0 text-sm font-semibold text-rose-700 disabled:opacity-50">Remove</button>
            </div>
          ) : form.imageUrl ? (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <img src={form.imageUrl} alt={`${form.roomName || 'Room'} photo`} className="size-24 rounded-lg object-cover" />
              <button type="button" disabled={submitting} onClick={() => updateField('imageUrl', null)} className="text-sm font-semibold text-rose-700 disabled:opacity-50">Remove current photo</button>
            </div>
          ) : null}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Room photo"
            disabled={submitting}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              if (file) setSelectedPhoto(file)
              event.currentTarget.value = ''
            }}
            className="mt-4 block w-full rounded-lg border border-dashed border-[#ddd2c6] bg-[#faf7f2] p-3 text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[#a95636]"
          />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Availability</h2>
          <label className="mt-5 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={temporarilyUnavailable} onChange={(event) => setTemporarilyUnavailable(event.target.checked)} className="size-4 accent-[#c85d3b]" /> Mark this room temporarily unavailable</label>
        </section>
        <div className="flex justify-end gap-3"><Link to="/owner/rooms" className={secondaryButtonClass}>Cancel</Link><button className={primaryButtonClass} disabled={submitting}>{submitting ? 'Saving…' : roomId ? 'Save changes' : 'Register room'}</button></div>
      </form>
    </>
  )
}

export function RoomDetailsPage() {
  const { profile } = useAuth()
  const { roomId } = useParams()
  const [room, setRoom] = useState<RoomDocument | null>(null)
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!profile?.uid || !roomId) return
    void Promise.all([getOwnerRoom(roomId, profile.uid), getOwnerProperties(profile.uid)])
      .then(([roomItem, propertyItems]) => { setRoom(roomItem); setProperties(propertyItems) })
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setLoading(false))
  }, [profile?.uid, roomId])
  if (!ownerOnly(profile)) return <Alert>Only approved and active owners can manage rooms.</Alert>
  if (loading) {
    return (
      <LoadingRegion label="Loading room details">
        <PageTitleSkeleton />
        <div className="grid max-w-4xl gap-5 lg:grid-cols-2">
          <section aria-hidden="true" className="rounded-2xl border border-slate-200 bg-white p-6">
            <SkeletonImage className="mb-5 h-48 w-full rounded-xl" />
            <SkeletonHeading className="h-6 w-1/2" />
            <SkeletonParagraph lines={6} className="mt-6" />
          </section>
          <section aria-hidden="true" className="rounded-2xl border border-slate-200 bg-white p-6">
            <SkeletonHeading className="h-5 w-2/3" />
            <SkeletonParagraph lines={3} className="mt-4" />
            <SkeletonParagraph lines={4} className="mt-6" />
          </section>
        </div>
      </LoadingRegion>
    )
  }
  if (!room) return <Alert>{error || 'Room not found.'}</Alert>
  const property = properties.find((item) => item.id === room.propertyId)
  return (
    <>
      <PageTitle eyebrow="Owner workspace" title={room.roomName} description="View room details and current availability." action={<Link to={`/owner/rooms/${room.id}/edit`} className={primaryButtonClass}><Pencil size={16} /> Edit room</Link>} />
      {isNewRoom(room) && (
        <div className="mb-5 max-w-4xl">
          <StatusPill tone="blue">New room</StatusPill>
        </div>
      )}
      <div className="content-fade-in grid max-w-4xl gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">{room.imageUrl && <PropertyPlaceholder imageUrl={room.imageUrl} alt={`${room.roomName} room`} className="mb-5 h-48 w-full" />}<div className="flex items-start justify-between gap-3"><div><p className="text-sm text-slate-500">{property?.propertyName || 'Property'}</p><h2 className="mt-1 text-xl font-bold text-slate-900">{roomTypeLabel(room.roomType)}</h2></div><StatusPill tone={statusTone[room.availabilityStatus]}>{statusLabel(room.availabilityStatus)}</StatusPill></div><dl className="mt-6 grid grid-cols-2 gap-4 text-sm"><div><dt className="text-slate-500">Monthly rent</dt><dd className="mt-1 font-semibold">{formatPrice(room.monthlyPrice)}</dd></div><div><dt className="text-slate-500">Advance</dt><dd className="mt-1 font-semibold">{formatPrice(room.advancePayment)}</dd></div><div><dt className="text-slate-500">Maximum occupants</dt><dd className="mt-1 font-semibold">{room.maximumOccupants}</dd></div><div><dt className="text-slate-500">Current occupants</dt><dd className="mt-1 font-semibold">{room.currentOccupants}</dd></div><div><dt className="text-slate-500">Available spaces</dt><dd className="mt-1 font-semibold">{room.availableSpaces}</dd></div><div><dt className="text-slate-500">Gender policy</dt><dd className="mt-1 font-semibold capitalize">{room.genderPolicy}</dd></div></dl></section>
        <section className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="font-bold text-slate-900">Facilities and payment conditions</h2><p className="mt-3 text-sm text-slate-600">{room.facilities.length ? room.facilities.map((facility) => facility.replaceAll('_', ' ')).join(', ') : 'No facilities listed.'}</p><dl className="mt-6 grid gap-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-slate-500">Utilities included</dt><dd className="font-semibold">{room.utilitiesIncluded ? 'Yes' : 'No'}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Sharing arrangement</dt><dd className="font-semibold capitalize">{room.sharingArrangement.replace('_', ' ')}</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Last updated</dt><dd className="font-semibold">{formatRoomTimestamp(room)}</dd></div></dl></section>
      </div>
    </>
  )
}
