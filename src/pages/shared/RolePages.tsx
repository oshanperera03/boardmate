import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Building2,
  Clock3,
  Mail,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageTitle, Alert, Field, primaryButtonClass, secondaryButtonClass, Spinner, StatusPill } from '../../components/common/UI'
import { campusOptions } from '../../constants/campuses'
import { useAuth } from '../../contexts/AuthContext'
import { logout, requestPasswordReset } from '../../services/auth/authService'
import { createProperty, getOwnerProperties, getOwnerPropertyStats } from '../../services/properties/propertyService'
import { getOwnerRooms } from '../../services/rooms/roomService'
import { uploadPropertyImages, type ImageUploadProgress } from '../../services/storage/storageService'
import { updateOwnProfile } from '../../services/users/userService'
import type { CampusDistanceRange, FacilityOption, GenderPolicy, PreferredContactMethod, PropertyDocument, PropertyType, RoomArrangement } from '../../types/property'
import { getAppErrorMessage, sriLankanPhonePattern } from '../../utils/validation'
import { formatCampusDistanceRange, formatNearbyCampusDistances, getNearbyCampusNames } from '../../utils/propertyLocation'

const propertyTypeOptions: Array<{ value: PropertyType; label: string }> = [
  { value: 'boarding_house', label: 'Boarding House' },
  { value: 'annex', label: 'Annex' },
  { value: 'hostel', label: 'Hostel' },
  { value: 'shared_accommodation', label: 'Shared Accommodation' },
  { value: 'apartment', label: 'Apartment' },
]

const genderOptions: Array<{ value: GenderPolicy; label: string }> = [
  { value: 'boys', label: 'Boys Only' },
  { value: 'girls', label: 'Girls Only' },
  { value: 'mixed', label: 'Mixed' },
]

const roomArrangementOptions: Array<{ value: RoomArrangement; label: string }> = [
  { value: 'separate_rooms', label: 'Separate rooms' },
  { value: 'mixed_rooms', label: 'Mixed rooms' },
  { value: 'shared_rooms', label: 'Shared rooms' },
]

const facilityOptions: Array<{ value: FacilityOption; label: string }> = [
  { value: 'wifi', label: 'Wi‑Fi' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'water', label: 'Water' },
  { value: 'attached_bathroom', label: 'Attached bathroom' },
  { value: 'shared_bathroom', label: 'Shared bathroom' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'washing_machine', label: 'Washing machine' },
  { value: 'parking', label: 'Parking' },
  { value: 'cctv', label: 'CCTV' },
  { value: 'security', label: 'Security' },
  { value: 'air_conditioning', label: 'Air conditioning' },
  { value: 'furnished_rooms', label: 'Furnished rooms' },
  { value: 'meals_provided', label: 'Meals provided' },
]

const campusDistanceRangeOptions = [
  { value: 'within_1_km', label: 'Within 1 km', minKm: 0, maxKm: 1 },
  { value: '1_to_3_km', label: '1–3 km', minKm: 1, maxKm: 3 },
  { value: '3_to_5_km', label: '3–5 km', minKm: 3, maxKm: 5 },
  { value: '5_to_10_km', label: '5–10 km', minKm: 5, maxKm: 10 },
  { value: 'over_10_km', label: 'More than 10 km', minKm: 10, maxKm: null },
]

const initialForm = {
  propertyName: '',
  propertyType: 'boarding_house' as PropertyType,
  city: '',
  address: '',
  campusRanges: [{ campus: '', distanceRange: '' }] as Array<{ campus: string; distanceRange: string }>,
  mapLink: '',
  genderPolicy: 'boys' as GenderPolicy,
  roomArrangement: 'separate_rooms' as RoomArrangement,
  separateFloors: false,
  separateRooms: false,
  sharedBedroomsAllowed: false,
  facilities: [] as FacilityOption[],
  images: [] as string[],
  contactName: '',
  contactPhone: '',
  whatsapp: '',
  preferredMethod: 'phone' as PreferredContactMethod,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPropertyForm(value: unknown): value is typeof initialForm {
  return isRecord(value)
    && typeof value.propertyName === 'string'
    && propertyTypeOptions.some((option) => option.value === value.propertyType)
    && typeof value.city === 'string'
    && typeof value.address === 'string'
    && Array.isArray(value.campusRanges)
    && value.campusRanges.every((range) => isRecord(range)
      && typeof range.campus === 'string'
      && typeof range.distanceRange === 'string')
    && typeof value.mapLink === 'string'
    && genderOptions.some((option) => option.value === value.genderPolicy)
    && roomArrangementOptions.some((option) => option.value === value.roomArrangement)
    && typeof value.separateFloors === 'boolean'
    && typeof value.separateRooms === 'boolean'
    && typeof value.sharedBedroomsAllowed === 'boolean'
    && Array.isArray(value.facilities)
    && value.facilities.every((facility) => facilityOptions.some((option) => option.value === facility))
    && Array.isArray(value.images)
    && value.images.every((image) => typeof image === 'string')
    && typeof value.contactName === 'string'
    && typeof value.contactPhone === 'string'
    && typeof value.whatsapp === 'string'
    && (value.preferredMethod === 'phone' || value.preferredMethod === 'whatsapp' || value.preferredMethod === 'either')
}

function propertyDraftKey(ownerId: string): string {
  return `boardmate:owner-property-draft:${ownerId}`
}

function restorePropertyDraft(ownerId: string): { form: typeof initialForm; notice: string; error: boolean } {
  try {
    const savedDraft = sessionStorage.getItem(propertyDraftKey(ownerId))
    if (!savedDraft) return { form: initialForm, notice: '', error: false }
    const parsed: unknown = JSON.parse(savedDraft)
    if (isPropertyForm(parsed)) {
      return { form: parsed, notice: 'Your previous property details have been restored.', error: false }
    }
    if (!isRecord(parsed) || !isPropertyForm(parsed.form)) {
      return { form: initialForm, notice: 'Your previous draft could not be restored. You can start a new one.', error: true }
    }
    return { form: parsed.form, notice: 'Your previous property details have been restored.', error: false }
  } catch {
    return { form: initialForm, notice: 'Automatic draft saving is unavailable in this browser tab. Keep the form open while collecting details.', error: true }
  }
}

export function StudentDashboard() {
  const { profile } = useAuth()
  return (
    <>
      <PageTitle eyebrow="Student workspace" title={`Welcome, ${profile?.fullName.split(' ')[0] || 'there'}!`} description="Discover approved boarding properties and rooms with available spaces." />
      <section className="overflow-hidden rounded-2xl border border-blue-100 bg-white">
        <div className="grid gap-8 p-6 sm:p-9 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-[#183b63]"><Sparkles size={14} /> Verified listings</span>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">Find a place that fits your student life.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">Search by campus, budget, room type, gender policy, facilities and availability.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/student/search" className={primaryButtonClass}>Find accommodation <ArrowRight size={16} /></Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            <div className="flex items-center gap-3 rounded-xl bg-[#f7f9fc] p-4"><span className="grid size-10 place-items-center rounded-lg bg-white text-[#2b65a0]"><BadgeCheck size={19} /></span><div><p className="text-sm font-semibold text-slate-800">Account verified</p><p className="text-xs text-slate-500">Your email is confirmed</p></div></div>
            <div className="flex items-center gap-3 rounded-xl bg-[#f7f9fc] p-4"><span className="grid size-10 place-items-center rounded-lg bg-white text-[#2b65a0]"><BookOpen size={19} /></span><div><p className="text-sm font-semibold text-slate-800">Profile ready</p><p className="text-xs text-slate-500">Update details any time</p></div></div>
          </div>
        </div>
      </section>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm font-semibold text-slate-800">Keep your details up to date</p><p className="mt-1 text-sm leading-6 text-slate-500">Your contact information helps us keep your account accurate.</p><Link to="/student/settings" className="mt-3 inline-block text-sm font-semibold text-[#183b63]">Edit profile →</Link></div>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm font-semibold text-slate-800">My bookings</p><p className="mt-1 text-sm leading-6 text-slate-500">View your request status, cancellations and owner decisions.</p><Link to="/student/bookings" className="mt-3 inline-block text-sm font-semibold text-[#183b63]">Open bookings →</Link></div>
        <div className="rounded-xl border border-slate-200 bg-white p-5"><p className="text-sm font-semibold text-slate-800">Account security</p><p className="mt-1 text-sm leading-6 text-slate-500">Manage your sign-in and password settings.</p><Link to="/student/settings" className="mt-3 inline-block text-sm font-semibold text-[#183b63]">Account settings →</Link></div>
      </div>
    </>
  )
}

export function OwnerSettingsPage() {
  const { profile, refreshProfile } = useAuth()
  const rejected = profile?.approvalStatus === 'rejected'
  const suspended = profile?.accountStatus === 'suspended'
  const approved = profile?.approvalStatus === 'approved' && !suspended
  const [fullName, setFullName] = useState(profile?.fullName || '')
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber || '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const phone = phoneNumber.replace(/[\s()-]/g, '')
    if (!fullName.trim()) return setError('Enter your full name.')
    if (!sriLankanPhonePattern.test(phone)) return setError('Enter a valid Sri Lankan mobile number.')
    if (!profile) return setError('Your account profile could not be loaded.')
    setBusy(true)
    try {
      await updateOwnProfile(profile.uid, fullName.trim(), phone)
      await refreshProfile()
      setMessage('Your profile has been updated.')
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle eyebrow="Owner workspace" title="Settings" description="Manage your account details and check your owner account status." />
      <div className={`mb-6 max-w-3xl rounded-2xl border bg-white p-5 sm:p-7 ${suspended || rejected ? 'border-rose-200' : approved ? 'border-emerald-200' : 'border-amber-200'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-4">
            <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${suspended || rejected ? 'bg-rose-50 text-rose-700' : approved ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
              {suspended || rejected ? <ShieldAlert size={23} /> : approved ? <BadgeCheck size={23} /> : <Clock3 size={23} />}
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900">{suspended ? 'This account has been suspended' : rejected ? 'Your registration was not approved' : approved ? 'Your account is approved' : 'Your request is awaiting review'}</h2>
              <p className="mt-2 text-sm leading-6 text-slate-500">{suspended ? 'Access to owner features is disabled. Please contact the platform administrator for assistance.' : rejected ? 'Your account cannot access owner features. Review the administrator’s note below or contact support if you have questions.' : approved ? 'Your owner account is approved. You can create property listings, manage rooms, and respond to booking requests.' : 'Your owner account is under review. Owner actions will be available after an administrator approves your account.'}</p>
              {rejected && profile?.rejectionReason && <div className="mt-4 rounded-lg bg-rose-50 p-4"><p className="text-xs font-bold uppercase tracking-wider text-rose-800">Administrator’s reason</p><p className="mt-1 text-sm leading-6 text-rose-900">{profile.rejectionReason}</p></div>}
              <div className="mt-5 flex flex-wrap gap-3">
                {approved && <Link to="/owner/profile" className={secondaryButtonClass}>Review my profile</Link>}
                <a href="mailto:support@boardmate.lk" className={secondaryButtonClass}>Contact support</a>
              </div>
            </div>
          </div>
          <StatusPill tone={suspended || rejected ? 'red' : approved ? 'green' : 'amber'}>{suspended ? 'Suspended' : profile?.approvalStatus || 'Unknown'}</StatusPill>
        </div>
      </div>
      <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
        <h2 className="mb-5 text-lg font-bold text-slate-900">Account details</h2>
        <form className="grid gap-5" onSubmit={submit}>
          {error && <Alert>{error}</Alert>}
          {message && <Alert type="success">{message}</Alert>}
          <Field label="Full name" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={100} />
          <Field label="Email address" type="email" value={profile?.email || ''} disabled />
          <Field label="Sri Lankan mobile number" type="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} required />
          <div><button className={primaryButtonClass} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
        </form>
      </div>
    </>
  )
}

export function OwnerProfilePage() {
  const { profile } = useAuth()
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!profile?.uid) return
    void getOwnerProperties(profile.uid)
      .then(setProperties)
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setLoading(false))
  }, [profile?.uid])

  const statusTone = { pending: 'amber', approved: 'green', rejected: 'red' } as const

  return (
    <>
      <PageTitle
        eyebrow="Owner workspace"
        title="Student-facing profile"
        description="Preview your property pages exactly as students see them."
        action={<Link to="/owner/settings" className={secondaryButtonClass}>Account settings</Link>}
      />
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      {loading ? (
        <Spinner label="Loading your profile" />
      ) : properties.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Building2 className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-4 text-xl font-bold text-slate-900">No properties to preview</h2>
          <p className="mt-2 text-sm text-slate-500">Add a property to see its student-facing page here.</p>
          <Link to="/owner/properties/new" className={`${primaryButtonClass} mt-5`}><Plus size={16} /> Add New Property</Link>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {properties.map((property) => (
            <article key={property.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {property.images[0]
                ? <img src={property.images[0]} alt={property.propertyName} className="h-48 w-full object-cover" />
                : <div className="grid h-48 place-items-center bg-slate-100 text-slate-500"><Building2 size={36} /></div>}
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{property.propertyName}</h2>
                    <p className="mt-1 text-sm text-slate-500">{property.location.city}</p>
                  </div>
                  <StatusPill tone={statusTone[property.approvalStatus]}>{property.approvalStatus}</StatusPill>
                </div>
                <p className="mt-3 text-sm text-slate-600">
                  {property.approvalStatus === 'approved'
                    ? 'This property is visible to students.'
                    : `Students cannot see this property while it is ${property.approvalStatus}.`}
                </p>
                <Link to={`/owner/profile/${property.id}`} className={`${primaryButtonClass} mt-5`}>
                  Preview student page
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}

export function StudentProfilePage() {
  const { profile } = useAuth()

  if (!profile) return <Alert>Your account profile could not be loaded.</Alert>

  const joinedDate = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-LK', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Not available'

  return (
    <>
      <PageTitle
        eyebrow="Student workspace"
        title="My profile"
        description="View your BoardMate student account information."
        action={<Link to="/student/settings" className={secondaryButtonClass}>Edit profile</Link>}
      />
      <div className="grid max-w-4xl gap-5 lg:grid-cols-[0.7fr_1.3fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <div className="mx-auto grid size-24 place-items-center rounded-full bg-blue-50 text-3xl font-bold text-[#183b63]">
            {profile.fullName.charAt(0).toUpperCase()}
          </div>
          <h2 className="mt-4 text-xl font-bold text-slate-900">{profile.fullName}</h2>
          <p className="mt-1 text-sm capitalize text-slate-500">Student account</p>
          <div className="mt-4 flex justify-center">
            <StatusPill tone={profile.accountStatus === 'active' ? 'green' : 'red'}>
              {profile.accountStatus === 'active' ? 'Active account' : 'Suspended'}
            </StatusPill>
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Profile details</h2>
          <dl className="mt-5 divide-y divide-slate-100">
            <div className="grid gap-1 py-4 sm:grid-cols-[180px_1fr]">
              <dt className="text-sm text-slate-500">Full name</dt>
              <dd className="text-sm font-semibold text-slate-900">{profile.fullName}</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[180px_1fr]">
              <dt className="text-sm text-slate-500">Email address</dt>
              <dd className="break-all text-sm font-semibold text-slate-900">{profile.email}</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[180px_1fr]">
              <dt className="text-sm text-slate-500">Mobile number</dt>
              <dd className="text-sm font-semibold text-slate-900">{profile.phoneNumber || 'Not provided'}</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[180px_1fr]">
              <dt className="text-sm text-slate-500">Account role</dt>
              <dd className="text-sm font-semibold capitalize text-slate-900">{profile.role}</dd>
            </div>
            <div className="grid gap-1 py-4 sm:grid-cols-[180px_1fr]">
              <dt className="text-sm text-slate-500">Member since</dt>
              <dd className="text-sm font-semibold text-slate-900">{joinedDate}</dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  )
}

export function StudentSettingsPage() {
  const { profile, refreshProfile } = useAuth()
  const [fullName, setFullName] = useState(profile?.fullName || '')
  const [phoneNumber, setPhoneNumber] = useState(profile?.phoneNumber || '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    const phone = phoneNumber.replace(/[\s()-]/g, '')
    if (!fullName.trim()) return setError('Enter your full name.')
    if (!sriLankanPhonePattern.test(phone)) return setError('Enter a valid Sri Lankan mobile number.')
    if (!profile) return setError('Your account profile could not be loaded.')
    setBusy(true)
    try {
      await updateOwnProfile(profile.uid, fullName.trim(), phone)
      await refreshProfile()
      setFullName(fullName.trim())
      setPhoneNumber(phone)
      setMessage('Your profile has been updated.')
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword() {
    if (!profile?.email) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await requestPasswordReset(profile.email)
      setMessage('A password reset link has been sent to your email.')
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageTitle eyebrow="Student workspace" title="Account settings" description="Update your profile details and manage account security." />
      <div className="grid max-w-4xl gap-5">
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-lg font-bold text-slate-900">Profile details</h2>
          <form className="mt-5 grid max-w-2xl gap-5" onSubmit={saveProfile}>
            {error && <Alert>{error}</Alert>}
            {message && <Alert type="success">{message}</Alert>}
            <Field label="Full name" autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={100} />
            <Field label="Email address" type="email" value={profile?.email || ''} disabled />
            <Field label="Sri Lankan mobile number" type="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} required />
            <div><button className={primaryButtonClass} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
          </form>
        </section>
        <section className="max-w-4xl divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white px-5 sm:px-7">
          <div className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div className="flex items-start gap-3"><span className="grid size-10 place-items-center rounded-lg bg-blue-50 text-[#2b65a0]"><Mail size={18} /></span><div><p className="text-sm font-semibold text-slate-800">Email address</p><p className="mt-1 text-sm text-slate-500">{profile?.email}</p></div></div>
            <StatusPill tone="green">Verified</StatusPill>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 py-5">
            <div><p className="text-sm font-semibold text-slate-800">Password</p><p className="mt-1 text-sm text-slate-500">Request a secure password reset link by email.</p></div>
            <button onClick={resetPassword} className={secondaryButtonClass} disabled={busy}>{busy ? 'Sending…' : 'Reset password'}</button>
          </div>
        </section>
      </div>
    </>
  )
}

export function OwnerDashboard() {
  const { profile } = useAuth()
  const location = useLocation()
  const [stats, setStats] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 })
  const [roomStats, setRoomStats] = useState({ total: 0, available: 0, partiallyAvailable: 0, occupied: 0, temporarilyUnavailable: 0 })
  const isPending = profile?.approvalStatus === 'pending'
  const approvalNotice = (location.state as { ownerApprovalNotice?: boolean } | null)?.ownerApprovalNotice === true

  useEffect(() => {
    if (!profile?.uid || profile.approvalStatus !== 'approved') return
    void getOwnerPropertyStats(profile.uid)
      .then(setStats)
      .catch(() => setStats({ total: 0, pending: 0, approved: 0, rejected: 0 }))
    void getOwnerRooms(profile.uid)
      .then((rooms) => setRoomStats({
        total: rooms.length,
        available: rooms.filter((room) => room.availabilityStatus === 'available').length,
        partiallyAvailable: rooms.filter((room) => room.availabilityStatus === 'partially_available').length,
        occupied: rooms.filter((room) => room.availabilityStatus === 'occupied').length,
        temporarilyUnavailable: rooms.filter((room) => room.availabilityStatus === 'temporarily_unavailable').length,
      }))
      .catch(() => setRoomStats({ total: 0, available: 0, partiallyAvailable: 0, occupied: 0, temporarilyUnavailable: 0 }))
  }, [profile?.approvalStatus, profile?.uid])

  return (
    <>
      <PageTitle
        eyebrow="Boarding owner workspace"
        title={`Welcome, ${profile?.fullName.split(' ')[0] || 'there'}`}
        description={isPending ? 'Explore your owner dashboard while your account is being reviewed.' : 'Manage your property listings and keep track of submissions and approvals.'}
        action={<StatusPill tone={isPending ? 'amber' : 'green'}>{isPending ? 'Pending review' : 'Approved'}</StatusPill>}
      />
      {isPending && (
        <Alert type="info">
          {approvalNotice
            ? 'Your account is not verified yet. Your request is under review, and you can use owner features after approval.'
            : 'Your account is under review. You can explore all owner features; actions will be enabled after an administrator approves your account.'}
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Total properties</p>
          <p className="mt-3 text-3xl font-bold text-slate-900">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Pending</p>
          <p className="mt-3 text-3xl font-bold text-amber-600">{stats.pending}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Approved</p>
          <p className="mt-3 text-3xl font-bold text-emerald-600">{stats.approved}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-sm font-medium text-slate-500">Rejected</p>
          <p className="mt-3 text-3xl font-bold text-rose-600">{stats.rejected}</p>
        </div>
      </div>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold text-slate-900">Room management</h2><p className="mt-1 text-sm text-slate-500">Track room capacity and availability across your properties.</p></div>
          <Link to="/owner/rooms" className={secondaryButtonClass}>Manage rooms</Link>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Total rooms</p><p className="mt-2 text-2xl font-bold text-slate-900">{roomStats.total}</p></div>
          <div className="rounded-xl bg-emerald-50 p-4"><p className="text-xs text-emerald-700">Available</p><p className="mt-2 text-2xl font-bold text-emerald-700">{roomStats.available}</p></div>
          <div className="rounded-xl bg-amber-50 p-4"><p className="text-xs text-amber-700">Partially available</p><p className="mt-2 text-2xl font-bold text-amber-700">{roomStats.partiallyAvailable}</p></div>
          <div className="rounded-xl bg-rose-50 p-4"><p className="text-xs text-rose-700">Occupied</p><p className="mt-2 text-2xl font-bold text-rose-700">{roomStats.occupied}</p></div>
          <div className="rounded-xl bg-slate-100 p-4"><p className="text-xs text-slate-600">Temporarily unavailable</p><p className="mt-2 text-2xl font-bold text-slate-700">{roomStats.temporarilyUnavailable}</p></div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-blue-100 bg-white p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold text-slate-900">Booking management</h2><p className="mt-1 text-sm text-slate-500">Review student requests, accept or reject bookings, and complete confirmed stays.</p></div>
          <Link to="/owner/bookings" className={secondaryButtonClass}>Open bookings</Link>
        </div>
      </section>

      <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-100 bg-white p-6 sm:p-7">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-violet-50 text-violet-700"><Sparkles size={19} /></span>
          <div><h2 className="font-bold text-slate-900">Get your room seen first</h2><p className="mt-1 text-sm text-slate-500">Upgrade a room to Pro for LKR 200 and feature it in student search for 7 days.</p></div>
        </div>
        <Link to="/owner/featured" className={primaryButtonClass}>View Pro upgrade</Link>
      </section>

      <div className={`mt-6 rounded-2xl border bg-white p-6 sm:p-9 ${isPending ? 'border-amber-100' : 'border-emerald-100'}`}>
        <div className="flex max-w-2xl items-start gap-4">
          <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${isPending ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-700'}`}>{isPending ? <Clock3 size={24} /> : <BadgeCheck size={24} />}</span>
          <div>
            <h2 className="text-xl font-bold text-slate-900">{isPending ? 'Your account is awaiting approval' : 'Your account is approved'}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">{isPending ? 'All owner tools are shown on this dashboard. Creating or managing boarding properties and rooms will be available once your account is verified.' : 'You can now register boarding properties, review submissions, and manage your active listings.'}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link className={primaryButtonClass} to="/owner/properties/new">Add New Property <Plus size={16} /></Link>
              <Link className={secondaryButtonClass} to="/owner/rooms">Manage rooms</Link>
              <Link className={secondaryButtonClass} to="/owner/properties">My Properties</Link>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export function OwnerPropertyFormPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(initialForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [draftReady, setDraftReady] = useState(false)
  const [draftNotice, setDraftNotice] = useState('')
  const [draftNoticeError, setDraftNoticeError] = useState(false)
  const [selectedImages, setSelectedImages] = useState<File[]>([])
  const [uploadedImageUrls, setUploadedImageUrls] = useState<string[]>([])
  const [imageUploadProgress, setImageUploadProgress] = useState<ImageUploadProgress[]>([])

  useEffect(() => {
    if (!profile?.uid) return
    const draft = restorePropertyDraft(profile.uid)
    setForm(draft.form)
    setDraftNotice(draft.notice)
    setDraftNoticeError(draft.error)
    setDraftReady(true)
  }, [profile?.uid])

  useEffect(() => {
    if (!draftReady || !profile?.uid) return
    try {
      sessionStorage.setItem(propertyDraftKey(profile.uid), JSON.stringify({ form }))
      setDraftNotice('')
      setDraftNoticeError(false)
    } catch {
      setDraftNotice('Automatic draft saving is unavailable in this browser tab. Keep the form open while collecting details.')
      setDraftNoticeError(true)
    }
  }, [draftReady, form, profile?.uid])

  if (!profile || profile.role !== 'owner' || profile.approvalStatus !== 'approved' || profile.accountStatus !== 'active') {
    return <Alert>Only approved owner accounts can submit properties.</Alert>
  }

  function updateField<K extends keyof typeof initialForm>(key: K, value: (typeof initialForm)[K]) {
    setForm((previous) => ({ ...previous, [key]: value }))
    setErrors((previous) => ({ ...previous, [key]: '' }))
  }

  function updateCampusRange(index: number, key: 'campus' | 'distanceRange', value: string) {
    setForm((previous) => ({
      ...previous,
      campusRanges: previous.campusRanges.map((range, rangeIndex) =>
        rangeIndex === index ? { ...range, [key]: value } : range,
      ),
    }))
    setErrors((previous) => ({
      ...previous,
      [`campusRanges.${index}.campus`]: '',
      [`campusRanges.${index}.distanceRange`]: '',
      campusRanges: '',
    }))
  }

  function validateForm() {
    const nextErrors: Record<string, string> = {}

    if (!form.propertyName.trim()) nextErrors.propertyName = 'Property name is required.'
    if (!form.city.trim()) nextErrors.city = 'City or town is required.'
    if (!form.address.trim()) nextErrors.address = 'Full address is required.'
    if (form.campusRanges.length === 0) nextErrors.campusRanges = 'Add at least one nearby campus.'
    form.campusRanges.forEach((range, index) => {
      if (!range.campus) nextErrors[`campusRanges.${index}.campus`] = 'Select a campus.'
      if (!campusDistanceRangeOptions.some((option) => option.value === range.distanceRange)) {
        nextErrors[`campusRanges.${index}.distanceRange`] = 'Select a distance range.'
      }
    })
    if (!form.mapLink.trim()) nextErrors.mapLink = 'Map link is required.'
    if (!form.genderPolicy) nextErrors.genderPolicy = 'Select a gender policy.'
    if (!form.roomArrangement) nextErrors.roomArrangement = 'Select a room arrangement.'
    if (!form.contactName.trim()) nextErrors.contactName = 'Contact person name is required.'
    if (!form.contactPhone.trim()) nextErrors.contactPhone = 'Phone number is required.'
    else if (!sriLankanPhonePattern.test(form.contactPhone.replace(/[\s()-]/g, ''))) {
      nextErrors.contactPhone = 'Enter a valid Sri Lankan mobile number.'
    }
    if (form.whatsapp.trim() && !sriLankanPhonePattern.test(form.whatsapp.replace(/[\s()-]/g, ''))) {
      nextErrors.whatsapp = 'Enter a valid WhatsApp number.'
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setErrors({})

    if (!profile) return

    const cleanPhone = form.contactPhone.replace(/[\s()-]/g, '')
    const cleanWhatsApp = form.whatsapp.replace(/[\s()-]/g, '')

    if (!validateForm()) return

    setSubmitting(true)

    try {
      let imageUrls = uploadedImageUrls
      if (imageUrls.length === 0 && selectedImages.length > 0) {
        imageUrls = await uploadPropertyImages(selectedImages, profile.uid, setImageUploadProgress)
        setUploadedImageUrls(imageUrls)
      }

      const nearbyCampuses: CampusDistanceRange[] = form.campusRanges.map((range) => {
        const distanceRange = campusDistanceRangeOptions.find((option) => option.value === range.distanceRange)
        if (!range.campus || !distanceRange) throw new Error('Select a campus and distance range for each entry.')
        return { campus: range.campus, minKm: distanceRange.minKm, maxKm: distanceRange.maxKm }
      })
      const primaryCampus = nearbyCampuses[0]

      await createProperty({
        ownerId: profile.uid,
        propertyName: form.propertyName.trim(),
        description: '',
        propertyType: form.propertyType,
        location: {
          province: '',
          district: '',
          city: form.city.trim(),
          address: form.address.trim(),
          nearbyCampus: primaryCampus.campus,
          distanceFromCampus: formatCampusDistanceRange(primaryCampus),
          nearbyCampuses,
          mapLink: form.mapLink.trim(),
        },
        genderPolicy: form.genderPolicy,
        roomArrangement: form.roomArrangement,
        separateFloors: form.separateFloors,
        separateRooms: form.separateRooms,
        sharedBedroomsAllowed: form.sharedBedroomsAllowed,
        facilities: form.facilities,
        images: imageUrls,
        contact: {
          name: form.contactName.trim(),
          phone: cleanPhone,
          whatsapp: cleanWhatsApp,
          preferredMethod: form.preferredMethod,
        },
      })

      let draftCleanupWarning = false
      try {
        sessionStorage.removeItem(propertyDraftKey(profile.uid))
      } catch {
        draftCleanupWarning = true
      }

      navigate('/owner/properties', {
        state: {
          message: 'Your property has been submitted successfully and is waiting for admin approval.',
          draftCleanupWarning,
        },
      })
    } catch (issue) {
      setErrors({ submit: getAppErrorMessage(issue) })
    } finally {
      setSubmitting(false)
    }
  }

  const renderStepContent = (stepIndex: number) => {
    switch (stepIndex) {
      case 0:
        return (
          <div className="grid gap-5">
            <Field label="Property name" value={form.propertyName} onChange={(event) => updateField('propertyName', event.target.value)} required />
            {errors.propertyName && <p className="text-sm text-rose-600">{errors.propertyName}</p>}
            <div className="grid gap-2">
              <label className="text-sm font-semibold text-slate-700">Property type</label>
              <div className="grid gap-3 sm:grid-cols-2">
                {propertyTypeOptions.map((type) => {
                  const selected = form.propertyType === type.value
                  return (
                    <label key={type.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${selected ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-100'}`}>
                      <input type="radio" name="propertyType" value={type.value} checked={selected} onChange={() => updateField('propertyType', type.value)} className="size-4 accent-[#183b63]" />
                      <span>{type.label}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          </div>
        )
      case 1:
        return (
          <div className="grid gap-5">
            <Field label="City or town" value={form.city} onChange={(event) => updateField('city', event.target.value)} required />
            <section className="grid gap-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 text-xs font-semibold text-slate-700 sm:text-sm">Nearby campuses and distance ranges</h3>
                <button
                  type="button"
                  disabled={form.campusRanges.length >= campusOptions.length}
                  onClick={() => setForm((previous) => ({
                    ...previous,
                    campusRanges: [...previous.campusRanges, { campus: '', distanceRange: '' }],
                  }))}
                  className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#183b63] transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 sm:py-2 sm:text-sm"
                >
                  Add campus
                </button>
              </div>
              {errors.campusRanges && <p className="text-sm text-rose-600">{errors.campusRanges}</p>}
              {form.campusRanges.map((range, index) => (
                <div key={index} className="grid grid-cols-2 gap-2 sm:gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <select
                        id={`campus-${index}`}
                        aria-label={`Campus ${index + 1}`}
                        value={range.campus}
                        onChange={(event) => updateCampusRange(index, 'campus', event.target.value)}
                        required
                        className="h-11 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                      >
                        <option value="">Select campus</option>
                        {campusOptions.map((campus) => (
                          <option
                            key={campus.value}
                            value={campus.value}
                            disabled={form.campusRanges.some((item, itemIndex) => itemIndex !== index && item.campus === campus.value)}
                          >
                            {campus.label}
                          </option>
                        ))}
                      </select>
                      {form.campusRanges.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove campus ${index + 1}`}
                          title="Remove campus"
                          onClick={() => {
                            setForm((previous) => ({
                              ...previous,
                              campusRanges: previous.campusRanges.filter((_, rangeIndex) => rangeIndex !== index),
                            }))
                            setErrors({})
                          }}
                          className="grid size-9 shrink-0 place-items-center rounded-lg text-rose-700 hover:bg-rose-50 hover:text-rose-900"
                        >
                          <X size={16} />
                        </button>
                      )}
                    </div>
                    {errors[`campusRanges.${index}.campus`] && <p className="mt-1.5 text-sm text-rose-600">{errors[`campusRanges.${index}.campus`]}</p>}
                  </div>
                  <div className="min-w-0">
                    <select
                      id={`campus-distance-${index}`}
                      aria-label={`Distance range for campus ${index + 1}`}
                      value={range.distanceRange}
                      onChange={(event) => updateCampusRange(index, 'distanceRange', event.target.value)}
                      required
                      className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                    >
                      <option value="">Select distance range</option>
                      {campusDistanceRangeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                    {errors[`campusRanges.${index}.distanceRange`] && <p className="mt-1.5 text-sm text-rose-600">{errors[`campusRanges.${index}.distanceRange`]}</p>}
                  </div>
                </div>
              ))}
            </section>
            <div>
              <Field label="Full address" value={form.address} onChange={(event) => updateField('address', event.target.value)} required />
              {errors.address && <p className="text-sm text-rose-600">{errors.address}</p>}
            </div>
            <div>
              <Field label="Map link" type="text" placeholder="https://maps.google.com/..." value={form.mapLink} onChange={(event) => updateField('mapLink', event.target.value)} required hint="Paste a Google Maps or other map link for this property." />
              {errors.mapLink && <p className="mt-1.5 text-sm text-rose-600">{errors.mapLink}</p>}
            </div>
          </div>
        )
      case 2:
        return (
          <div className="grid gap-6">
            <div className="grid gap-1.5">
              <label className="text-sm font-semibold text-slate-700">Gender policy</label>
              <div className="grid gap-3 sm:grid-cols-3">
                {genderOptions.map((option) => (
                  <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${form.genderPolicy === option.value ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-100'}`}>
                    <input type="radio" name="genderPolicy" value={option.value} checked={form.genderPolicy === option.value} onChange={() => updateField('genderPolicy', option.value)} className="size-4 accent-[#183b63]" />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-semibold text-slate-700">Room arrangement</label>
              <div className="grid gap-3 sm:grid-cols-3">
                {roomArrangementOptions.map((option) => {
                  const selected = form.roomArrangement === option.value
                  return (
                    <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${selected ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-100'}`}>
                      <input type="radio" name="roomArrangement" value={option.value} checked={selected} onChange={() => updateField('roomArrangement', option.value)} className="size-4 accent-[#183b63]" />
                      <span>{option.label}</span>
                    </label>
                  )
                })}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"><input type="checkbox" checked={form.separateFloors} onChange={(event) => updateField('separateFloors', event.target.checked)} /> Separate floors available</label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"><input type="checkbox" checked={form.separateRooms} onChange={(event) => updateField('separateRooms', event.target.checked)} /> Separate rooms available</label>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"><input type="checkbox" checked={form.sharedBedroomsAllowed} onChange={(event) => updateField('sharedBedroomsAllowed', event.target.checked)} /> Mixed-gender shared bedrooms allowed</label>
            </div>
          </div>
        )
      case 3:
        return (
          <div className="grid gap-3 sm:grid-cols-2">
            {facilityOptions.map((facility) => {
              const selected = form.facilities.includes(facility.value)
              return (
                <label key={facility.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition ${selected ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-100'}`}>
                  <input type="checkbox" checked={selected} onChange={() => {
                    const next = selected
                      ? form.facilities.filter((item) => item !== facility.value)
                      : [...form.facilities, facility.value]
                    updateField('facilities', next)
                  }} className="size-4 rounded accent-[#183b63]" />
                  <span>{facility.label}</span>
                </label>
              )
            })}
          </div>
        )
      case 4:
        return (
          <div className="grid gap-4">
            <div>
              <label htmlFor="property-images" className="text-sm font-semibold text-slate-700">Property photos (optional)</label>
              <p className="mt-1 text-sm text-slate-500">Choose JPEG, PNG, or WebP images. Each image can be up to 5 MB. Re-select these files if you refresh the form.</p>
              <input
                id="property-images"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={submitting || uploadedImageUrls.length > 0}
                onChange={(event) => {
                  const files = Array.from(event.currentTarget.files ?? [])
                  if (files.length > 0) {
                    setSelectedImages((current) => [...current, ...files])
                    setImageUploadProgress([])
                  }
                  event.currentTarget.value = ''
                }}
                className="mt-3 block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[#183b63]"
              />
            </div>
            {selectedImages.length > 0 && (
              <ul className="grid gap-2" aria-label="Selected property photos">
                {selectedImages.map((file, index) => (
                  <li key={`${file.name}-${file.lastModified}-${index}`} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span className="min-w-0 truncate text-slate-700">{file.name}</span>
                    <button
                      type="button"
                      className="shrink-0 font-semibold text-rose-700 disabled:opacity-50"
                      disabled={submitting || uploadedImageUrls.length > 0}
                      onClick={() => {
                        setSelectedImages((current) => current.filter((_, fileIndex) => fileIndex !== index))
                        setImageUploadProgress([])
                      }}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {imageUploadProgress.length > 0 && (
              <ul className="grid gap-2" role="status" aria-live="polite">
                {imageUploadProgress.map((item, index) => (
                  <li key={`${item.fileName}-${index}`} className="flex justify-between gap-3 text-sm text-slate-600">
                    <span className="min-w-0 truncate">{item.fileName}</span>
                    <span className="shrink-0">
                      {item.status === 'done' ? 'Uploaded' : item.status === 'uploading' ? 'Uploading…' : item.status === 'error' ? 'Failed' : 'Waiting'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {uploadedImageUrls.length > 0 && <p className="text-sm text-emerald-700">Photos uploaded and ready to submit.</p>}
          </div>
        )
      case 5:
        return (
          <div className="grid gap-5">
            <Field label="Contact person name" value={form.contactName} onChange={(event) => updateField('contactName', event.target.value)} required />
            {errors.contactName && <p className="text-sm text-rose-600">{errors.contactName}</p>}
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Phone number" type="tel" value={form.contactPhone} onChange={(event) => updateField('contactPhone', event.target.value)} required />
              <Field label="WhatsApp number (optional)" type="tel" value={form.whatsapp} onChange={(event) => updateField('whatsapp', event.target.value)} />
            </div>
            {errors.contactPhone && <p className="text-sm text-rose-600">{errors.contactPhone}</p>}
            {errors.whatsapp && <p className="text-sm text-rose-600">{errors.whatsapp}</p>}
            <div className="grid gap-1.5">
              <label className="text-sm font-semibold text-slate-700">Preferred contact method</label>
              <select value={form.preferredMethod} onChange={(event) => updateField('preferredMethod', event.target.value as PreferredContactMethod)} className="h-11 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100">
                <option value="phone">Phone</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="either">Either</option>
              </select>
            </div>
          </div>
        )
      default:
        return null
    }
  }

  return (
    <>
      <PageTitle eyebrow="Owner workspace" title="Add new property" description="Enter your property details below. The property will be submitted with a pending approval status." />

      <div className="mx-auto max-w-5xl rounded-3xl border border-slate-200 bg-white p-5 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          {draftNotice && <Alert type={draftNoticeError ? 'error' : 'info'}>{draftNotice}</Alert>}
          {errors.submit && <Alert>{errors.submit}</Alert>}
          <div className="grid gap-8">
            {[0, 1, 2, 3, 4, 5].map((stepIndex) => (
              <section key={stepIndex} className="border-b border-slate-200 pb-8 last:border-b-0 last:pb-0">
                {renderStepContent(stepIndex)}
              </section>
            ))}
          </div>
          <div className="flex justify-end border-t border-slate-200 pt-6">
            <button type="submit" className={primaryButtonClass} disabled={submitting}>{submitting ? 'Submitting…' : 'Submit Property'}</button>
          </div>
        </form>
      </div>
    </>
  )
}

export function OwnerPropertiesPage() {
  const { profile } = useAuth()
  const navigate = useLocation()
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const successMessage = (navigate.state as { message?: string } | null)?.message ?? ''
  const draftCleanupWarning = (navigate.state as { draftCleanupWarning?: boolean } | null)?.draftCleanupWarning === true

  useEffect(() => {
    if (!profile?.uid) {
      setLoading(false)
      return
    }

    void getOwnerProperties(profile.uid)
      .then((items) => setProperties(items))
      .catch((issue: unknown) => setError(getAppErrorMessage(issue)))
      .finally(() => setLoading(false))
  }, [profile?.uid])

  const statusTone = {
    pending: 'amber',
    approved: 'green',
    rejected: 'red',
  } as const

  return (
    <>
      <PageTitle eyebrow="Owner workspace" title="My properties" description="Review your submissions, update details, and monitor approval status." />
      {successMessage && <div className="mb-5"><Alert type="success">{successMessage}</Alert></div>}
      {draftCleanupWarning && <div className="mb-5"><Alert>We couldn’t clear the saved form draft. It may reappear if you start another property before refreshing this page.</Alert></div>}
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">Loading your properties…</div>
      ) : properties.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Building2 className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-4 text-xl font-bold text-slate-900">No properties yet</h2>
          <p className="mt-2 text-sm text-slate-500">Start by adding your first boarding property.</p>
          <Link to="/owner/properties/new" className={`${primaryButtonClass} mt-5`}><Plus size={16} /> Add New Property</Link>
        </div>
      ) : (
        <div className="grid gap-5">
          {properties.map((property) => (
            <article key={property.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="grid gap-4 md:grid-cols-[220px_1fr]">
                <div className="h-full min-h-[180px] bg-slate-100">
                  {property.images[0] ? (
                    <img src={property.images[0]} alt={property.propertyName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm font-semibold text-slate-500">No image</div>
                  )}
                </div>
                <div className="space-y-4 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900">{property.propertyName}</h3>
                      <p className="mt-1 text-sm text-slate-500">{propertyTypeOptions.find((item) => item.value === property.propertyType)?.label}</p>
                    </div>
                    <StatusPill tone={statusTone[property.approvalStatus]}>{property.approvalStatus}</StatusPill>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] uppercase tracking-wider text-slate-500">Location</p><p className="mt-1 text-sm font-medium text-slate-800">{property.location.city}</p></div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] uppercase tracking-wider text-slate-500">Nearby campuses</p><p className="mt-1 text-sm font-medium text-slate-800">{getNearbyCampusNames(property.location).join(', ') || 'Not specified'}</p></div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] uppercase tracking-wider text-slate-500">Distance ranges</p><p className="mt-1 text-sm font-medium text-slate-800">{formatNearbyCampusDistances(property.location)}</p></div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] uppercase tracking-wider text-slate-500">Gender policy</p><p className="mt-1 text-sm font-medium text-slate-800">{genderOptions.find((item) => item.value === property.genderPolicy)?.label}</p></div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] uppercase tracking-wider text-slate-500">Submitted</p><p className="mt-1 text-sm font-medium text-slate-800">{property.createdAt ? new Date(property.createdAt).toLocaleDateString() : '—'}</p></div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] uppercase tracking-wider text-slate-500">Contact</p><p className="mt-1 text-sm font-medium text-slate-800">{property.contact.name}</p></div>
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><p className="text-[11px] uppercase tracking-wider text-slate-500">Preferred method</p><p className="mt-1 text-sm font-medium text-slate-800">{property.contact.preferredMethod}</p></div>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  )
}

export function AccountSuspendedPage() {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  async function handleSignOut() {
    try {
      await logout()
      navigate('/')
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    }
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-20 text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-rose-50 text-rose-700"><ShieldAlert size={26} /></span>
      <h1 className="mt-5 text-2xl font-bold text-slate-900">Account suspended</h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">Protected features are unavailable for this account. Contact support if you believe this is an error.</p>
      {error && <div className="mt-4 text-left"><Alert>{error}</Alert></div>}
      <a href="mailto:support@boardmate.lk" className={`${secondaryButtonClass} mt-5`}>Contact support</a>
      <button onClick={handleSignOut} className={`${secondaryButtonClass} ml-2 mt-5`}>Sign out</button>
    </main>
  )
}
