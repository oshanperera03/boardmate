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
import { ScrollReveal } from '../../components/animations/ScrollReveal'
import { PropertyPlaceholder } from '../../components/properties/PropertyPlaceholder'
import { Alert, ContentFadeIn, Field, LoadingRegion, PageTitle, primaryButtonClass, secondaryButtonClass, SkeletonBlock, SkeletonHeading, SkeletonImage, SkeletonParagraph, StatusPill } from '../../components/common/UI'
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
    <div className="space-y-7">
      <ScrollReveal className="relative isolate overflow-hidden rounded-[28px] bg-[#f7f1e8] text-[#242323] shadow-[0_16px_45px_rgba(62,48,37,0.08)]">
        <img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1800&q=85" alt="" loading="lazy" className="cinematic-image absolute inset-y-0 right-0 h-full w-full object-cover opacity-25 sm:opacity-40 lg:w-[56%] lg:opacity-100" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#f7f1e8] via-[#f7f1e8]/90 to-[#f7f1e8]/45 lg:via-[#f7f1e8]/85 lg:to-transparent" />
        <div className="relative px-6 py-9 sm:px-10 sm:py-12 lg:py-16">
          <div>
            <p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">Student workspace</p>
            <h1 className="reveal-text reveal-text-delay-1 mt-3 max-w-2xl font-serif text-4xl leading-tight tracking-tight sm:text-5xl">Welcome, {profile?.fullName.split(' ')[0] || 'there'}.</h1>
            <p className="reveal-text reveal-text-delay-2 mt-4 max-w-xl text-sm leading-7 text-[#6c6259] sm:text-base">Find a place that fits your student life. Compare approved boardings by campus, monthly budget, room type and facilities.</p>
            <Link to="/student/search" className="reveal-text reveal-text-delay-3 mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#c85d3b] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#a9472a]">Find accommodation <ArrowRight size={16} /></Link>
          </div>
        </div>
      </ScrollReveal>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <ScrollReveal className="rounded-[26px] border border-[#e7e5df] bg-white p-6 shadow-[0_8px_30px_rgba(27,39,35,0.04)] sm:p-8">
          <div className="reveal-text flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#fff0e6] text-[#bd5b39]"><Building2 size={21} /></span>
            <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#ad5a39]">A better way to compare</p><h2 className="mt-1 font-serif text-2xl text-[#242323]">Know what matters before you visit.</h2></div>
          </div>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {[
              ['Location', 'Check distance and nearby campuses before choosing a property.'],
              ['Monthly cost', 'Compare prices and understand the room arrangement.'],
              ['Facilities', 'Look for essentials like Wi-Fi, meals, laundry and security.'],
              ['Reviews', 'Use feedback from students who have completed a stay.'],
            ].map(([title, description], index) => (
              <li key={title} className={`reveal-text reveal-text-delay-${index % 3 + 1} border-l-2 border-[#d99a7c] pl-4`}>
                <h3 className="text-sm font-semibold text-[#242323]">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-[#77736e]">{description}</p>
              </li>
            ))}
          </ul>
        </ScrollReveal>
        <ScrollReveal className="rounded-[26px] bg-[#f7f1e8] p-6 sm:p-8">
          <p className="reveal-text text-xs font-bold uppercase tracking-[0.16em] text-[#ad5a39]">Your next steps</p>
          <h2 className="reveal-text reveal-text-delay-1 mt-2 font-serif text-2xl text-[#242323]">From search to move-in.</h2>
          <ol className="mt-6 grid gap-5">
            {[
              ['01', 'Explore', 'Filter approved rooms near your campus.'],
              ['02', 'Arrange a visit', 'Send a request and track the owner’s response.'],
              ['03', 'Book with confidence', 'Review the room in person, then follow your booking in BoardMate.'],
            ].map(([number, title, description], index) => (
              <li key={number} className={`reveal-text reveal-text-delay-${index + 1} flex gap-3`}>
                <span className="font-serif text-2xl text-[#c85d3b]">{number}</span>
                <div><h3 className="text-sm font-semibold text-[#242323]">{title}</h3><p className="mt-1 text-sm leading-6 text-[#77736e]">{description}</p></div>
              </li>
            ))}
          </ol>
        </ScrollReveal>
      </div>

      <ScrollReveal className="grid gap-3 sm:grid-cols-3">
        {[
          { to: '/student/bookings', icon: BookOpen, title: 'My bookings', text: 'Follow visit requests, booking decisions and cancellations.' },
          { to: '/student/credits', icon: Sparkles, title: 'Booking credits', text: 'Check your available credits and review redemption activity.' },
          { to: '/student/settings', icon: BadgeCheck, title: 'Your account', text: 'Keep your contact details and sign-in information current.' },
        ].map(({ to, icon: Icon, title, text }, index) => (
          <Link key={to} to={to} className={`reveal-text reveal-text-delay-${index + 1} group rounded-[22px] border border-[#eee4d8] bg-white p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(62,48,37,0.09)]`}>
            <span className="grid size-11 place-items-center rounded-2xl bg-[#fff0e6] text-[#bd5b39] transition group-hover:bg-[#242323] group-hover:text-white"><Icon size={20} /></span>
            <h2 className="mt-4 font-serif text-xl text-[#242323]">{title}</h2>
            <p className="mt-1 text-sm leading-6 text-[#77736e]">{text}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#ad5a39]">Open {title.toLowerCase()} <ArrowRight size={15} /></span>
          </Link>
        ))}
      </ScrollReveal>
    </div>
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
        <LoadingRegion label="Loading your profile" className="grid gap-5 md:grid-cols-2">
          {[1, 2].map((item) => (
            <article key={item} aria-hidden="true" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <SkeletonImage className="h-48 w-full rounded-none" />
              <div className="space-y-3 p-5">
                <SkeletonHeading className="h-5 w-2/3" />
                <SkeletonBlock className="h-3 w-1/3 rounded-full" />
                <SkeletonParagraph lines={2} />
                <SkeletonBlock className="h-10 w-40 rounded-full" />
              </div>
            </article>
          ))}
        </LoadingRegion>
      ) : error ? null : properties.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Building2 className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-4 text-xl font-bold text-slate-900">No properties to preview</h2>
          <p className="mt-2 text-sm text-slate-500">Add a property to see its student-facing page here.</p>
          <Link to="/owner/properties/new" className={`${primaryButtonClass} mt-5`}><Plus size={16} /> Add New Property</Link>
        </div>
      ) : (
        <div className="content-fade-in grid gap-5 md:grid-cols-2">
          {properties.map((property) => (
            <article key={property.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              {property.images[0]
                ? <PropertyPlaceholder imageUrl={property.images[0]} alt={property.propertyName} className="h-48 w-full rounded-none" />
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

  const joinedDate = profile?.createdAt
    ? new Date(profile.createdAt).toLocaleDateString('en-LK', { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Not available'

  return (
    <>
      <PageTitle eyebrow="Student workspace" title="Settings" description="Manage your profile information and account security." />
      <div className="grid max-w-4xl gap-5">
        <section className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="grid size-16 place-items-center rounded-full bg-[#fff0e6] text-2xl font-bold text-[#a95636]">
            {profile?.fullName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-slate-900">{profile?.fullName}</h2>
            <p className="mt-1 break-all text-sm text-slate-500">{profile?.email}</p>
            <p className="mt-2 text-xs text-slate-500">Student account · Member since {joinedDate}</p>
          </div>
          {profile && <StatusPill tone={profile.accountStatus === 'active' ? 'green' : 'red'}>{profile.accountStatus === 'active' ? 'Active account' : 'Suspended'}</StatusPill>}
        </section>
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
            <div className="flex items-start gap-3"><span className="grid size-10 place-items-center rounded-lg bg-[#fff0e6] text-[#a95636]"><Mail size={18} /></span><div><p className="text-sm font-semibold text-slate-800">Email address</p><p className="mt-1 text-sm text-slate-500">{profile?.email}</p></div></div>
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
  const [roomStats, setRoomStats] = useState({ total: 0, available: 0, occupied: 0, temporarilyUnavailable: 0 })
  const [propertyStatsLoading, setPropertyStatsLoading] = useState(true)
  const [roomStatsLoading, setRoomStatsLoading] = useState(true)
  const [propertyStatsError, setPropertyStatsError] = useState('')
  const [roomStatsError, setRoomStatsError] = useState('')
  const isPending = profile?.approvalStatus === 'pending'
  const approvalNotice = (location.state as { ownerApprovalNotice?: boolean } | null)?.ownerApprovalNotice === true

  useEffect(() => {
    if (!profile?.uid || profile.approvalStatus !== 'approved') return
    void getOwnerPropertyStats(profile.uid)
      .then(setStats)
      .catch((issue: unknown) => setPropertyStatsError(getAppErrorMessage(issue)))
      .finally(() => setPropertyStatsLoading(false))
    void getOwnerRooms(profile.uid)
      .then((rooms) => setRoomStats({
        total: rooms.length,
        available: rooms.filter((room) => room.availabilityStatus === 'available').length,
        occupied: rooms.filter((room) => room.availabilityStatus === 'occupied').length,
        temporarilyUnavailable: rooms.filter((room) => room.availabilityStatus === 'temporarily_unavailable').length,
      }))
      .catch((issue: unknown) => setRoomStatsError(getAppErrorMessage(issue)))
      .finally(() => setRoomStatsLoading(false))
  }, [profile?.approvalStatus, profile?.uid])

  return (
    <div className="space-y-6">
      <ScrollReveal className="relative isolate overflow-hidden rounded-[28px] bg-[#f7f1e8] text-[#242323] shadow-[0_16px_45px_rgba(62,48,37,0.08)]">
        <img src="https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1800&q=85" alt="" loading="lazy" className="cinematic-image absolute inset-y-0 right-0 h-full w-full object-cover opacity-20 sm:opacity-40 lg:w-[56%] lg:opacity-100" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#f7f1e8] via-[#f7f1e8]/90 to-[#f7f1e8]/45 lg:via-[#f7f1e8]/85 lg:to-transparent" />
        <div className="relative flex flex-wrap items-start justify-between gap-6 p-6 sm:p-9 lg:p-11">
          <div className="max-w-2xl">
            <p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">Boarding owner workspace</p>
            <h1 className="reveal-text reveal-text-delay-1 mt-3 font-serif text-4xl leading-tight tracking-tight sm:text-5xl">Welcome, {profile?.fullName.split(' ')[0] || 'there'}.</h1>
            <p className="reveal-text reveal-text-delay-2 mt-4 text-sm leading-7 text-[#6c6259] sm:text-base">{isPending ? 'Explore your owner dashboard while your account is being reviewed.' : 'Manage your properties, rooms and student bookings from one place.'}</p>
            <div className="reveal-text reveal-text-delay-3 mt-6 flex flex-wrap gap-3">
              <Link to="/owner/properties" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#c85d3b] px-5 text-sm font-semibold text-white transition hover:bg-[#a9472a]">Manage properties <ArrowRight size={16} /></Link>
              <Link to="/owner/rooms" className="inline-flex min-h-11 items-center rounded-full border border-[#dfd2c4] bg-white/80 px-5 text-sm font-semibold text-[#39332e] transition hover:bg-white">Manage rooms</Link>
            </div>
          </div>
          <div className="reveal-text rounded-full border border-[#eadfd3] bg-white/80 px-4 py-2 backdrop-blur"><StatusPill tone={isPending ? 'amber' : 'green'}>{isPending ? 'Pending review' : 'Approved'}</StatusPill></div>
        </div>
      </ScrollReveal>
      {isPending && (
        <div className="reveal-text">
        <Alert type="info">
          {approvalNotice
            ? 'Your account is not verified yet. Your request is under review, and you can use owner features after approval.'
            : 'Your account is under review. You can explore all owner features; actions will be enabled after an administrator approves your account.'}
        </Alert>
        </div>
      )}

      <ScrollReveal className="rounded-[26px] border border-[#eee4d8] bg-white p-5 shadow-[0_8px_30px_rgba(62,48,37,0.04)] sm:p-7">
        <div className="reveal-text flex flex-wrap items-center justify-between gap-3 border-b border-[#eee8df] pb-4">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#ad5a39]">At a glance</p><h2 className="mt-1 font-serif text-2xl text-[#242323]">Your portfolio</h2></div>
          <Link to="/owner/properties" className="text-sm font-semibold text-[#ad5a39]">View properties <ArrowRight size={15} className="ml-1 inline" /></Link>
        </div>
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div className="reveal-text reveal-text-delay-1">
            <h3 className="font-serif text-lg text-[#242323]">Properties</h3>
            {isPending ? (
              <p className="mt-2 text-sm text-slate-500">Property statistics will appear after your account is approved.</p>
            ) : propertyStatsLoading ? (
              <LoadingRegion label="Loading property statistics" className="mt-2 divide-y divide-[#f1ece5]">
                {[1, 2, 3, 4].map((item) => <div key={item} aria-hidden="true" className="flex items-center justify-between gap-3 py-2.5"><SkeletonBlock className="h-3 w-28 rounded-full" /><SkeletonBlock className="h-4 w-10 rounded-full" /></div>)}
              </LoadingRegion>
            ) : propertyStatsError ? <div className="mt-3"><Alert>{propertyStatsError}</Alert></div> : (
              <ContentFadeIn>
                <dl className="mt-2 divide-y divide-[#f1ece5]">
                  {[['Total', stats.total], ['Pending review', stats.pending], ['Approved', stats.approved], ['Needs attention', stats.rejected]].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm"><dt className="text-[#77736e]">{label}</dt><dd className="font-semibold text-[#a95636]">{value}</dd></div>
                  ))}
                </dl>
              </ContentFadeIn>
            )}
          </div>
          <div className="reveal-text reveal-text-delay-2">
            <h3 className="font-serif text-lg text-[#242323]">Rooms</h3>
            {isPending ? (
              <p className="mt-2 text-sm text-slate-500">Room statistics will appear after your account is approved.</p>
            ) : roomStatsLoading ? (
              <LoadingRegion label="Loading room statistics" className="mt-2 divide-y divide-[#f1ece5]">
                {[1, 2, 3, 4].map((item) => <div key={item} aria-hidden="true" className="flex items-center justify-between gap-3 py-2.5"><SkeletonBlock className="h-3 w-28 rounded-full" /><SkeletonBlock className="h-4 w-10 rounded-full" /></div>)}
              </LoadingRegion>
            ) : roomStatsError ? <div className="mt-3"><Alert>{roomStatsError}</Alert></div> : (
              <ContentFadeIn>
                <dl className="mt-2 divide-y divide-[#f1ece5]">
                  {[['Total rooms', roomStats.total], ['Available', roomStats.available], ['Occupied', roomStats.occupied], ['Temporarily unavailable', roomStats.temporarilyUnavailable]].map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm"><dt className="text-[#77736e]">{label}</dt><dd className="font-semibold text-[#a95636]">{value}</dd></div>
                  ))}
                </dl>
              </ContentFadeIn>
            )}
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal className="grid gap-4 lg:grid-cols-2">
        <Link to="/owner/bookings" className="reveal-text group flex items-center justify-between gap-4 rounded-[24px] border border-[#eee4d8] bg-white p-5 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(62,48,37,0.09)] sm:p-6">
          <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#ad5a39]">Stay organized</p><h2 className="mt-1 font-serif text-2xl text-[#242323]">Booking management</h2><p className="mt-2 text-sm leading-6 text-[#77736e]">Review student requests, update decisions and complete confirmed stays.</p></div>
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#fff0e6] text-[#bd5b39] transition group-hover:bg-[#242323] group-hover:text-white"><ArrowRight size={19} /></span>
        </Link>
        <div className="reveal-text reveal-text-delay-1 flex flex-wrap items-center justify-between gap-4 rounded-[24px] bg-[#f7f1e8] p-5 text-[#242323] sm:p-6">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fff0e6] text-[#bd5b39]"><Sparkles size={19} /></span>
            <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#ad5a39]">For boarding owners</p><h2 className="mt-1 font-serif text-2xl">Get your rooms seen.</h2><p className="mt-2 text-sm leading-6 text-[#6c6259]">Feature a room in student search with a Pro upgrade.</p></div>
          </div>
          <Link to="/owner/featured" className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full bg-[#242323] px-4 text-sm font-bold text-white transition hover:bg-[#48433e]">View Pro <ArrowRight size={15} /></Link>
        </div>
      </ScrollReveal>
    </div>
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
                    <label key={type.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${selected ? 'border-[#ead1bf] bg-[#fff0e6] text-[#a95636]' : 'border-[#e8e1d8] bg-white text-slate-700 hover:border-[#e6c6b3]'}`}>
                      <input type="radio" name="propertyType" value={type.value} checked={selected} onChange={() => updateField('propertyType', type.value)} className="size-4 accent-[#c85d3b]" />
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
                  className="shrink-0 rounded-lg border border-[#e8e1d8] px-2.5 py-1.5 text-xs font-semibold text-[#a95636] transition hover:bg-[#fff8f1] disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 sm:py-2 sm:text-sm"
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
                        className="h-11 min-w-0 flex-1 rounded-lg border border-[#e8e1d8] bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15"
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
                      className="h-11 w-full rounded-lg border border-[#e8e1d8] bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15"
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
                  <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${form.genderPolicy === option.value ? 'border-[#ead1bf] bg-[#fff0e6] text-[#a95636]' : 'border-[#e8e1d8] bg-white text-slate-700 hover:border-[#e6c6b3]'}`}>
                    <input type="radio" name="genderPolicy" value={option.value} checked={form.genderPolicy === option.value} onChange={() => updateField('genderPolicy', option.value)} className="size-4 accent-[#c85d3b]" />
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
                    <label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${selected ? 'border-[#ead1bf] bg-[#fff0e6] text-[#a95636]' : 'border-[#e8e1d8] bg-white text-slate-700 hover:border-[#e6c6b3]'}`}>
                      <input type="radio" name="roomArrangement" value={option.value} checked={selected} onChange={() => updateField('roomArrangement', option.value)} className="size-4 accent-[#c85d3b]" />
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
                <label key={facility.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition ${selected ? 'border-[#ead1bf] bg-[#fff0e6] text-[#a95636]' : 'border-[#e8e1d8] bg-white text-slate-700 hover:border-[#e6c6b3]'}`}>
                  <input type="checkbox" checked={selected} onChange={() => {
                    const next = selected
                      ? form.facilities.filter((item) => item !== facility.value)
                      : [...form.facilities, facility.value]
                    updateField('facilities', next)
                  }} className="size-4 rounded accent-[#c85d3b]" />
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
                className="mt-3 block w-full rounded-lg border border-dashed border-[#ddd2c6] bg-[#faf7f2] p-3 text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-white file:px-3 file:py-2 file:text-sm file:font-semibold file:text-[#a95636]"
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
              <select value={form.preferredMethod} onChange={(event) => updateField('preferredMethod', event.target.value as PreferredContactMethod)} className="h-11 w-full rounded-lg border border-[#e8e1d8] bg-white px-3.5 text-sm text-slate-900 outline-none transition focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15">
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
      <PageTitle
        eyebrow="Owner workspace"
        title="Properties"
        description="Review your submissions, update details, and monitor approval status."
        action={<Link to="/owner/properties/new" className={primaryButtonClass}><Plus size={16} /> Add New Property</Link>}
      />
      {successMessage && <div className="mb-5"><Alert type="success">{successMessage}</Alert></div>}
      {draftCleanupWarning && <div className="mb-5"><Alert>We couldn’t clear the saved form draft. It may reappear if you start another property before refreshing this page.</Alert></div>}
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}

      {loading ? (
        <LoadingRegion label="Loading your properties" className="space-y-5">
          {[1, 2].map((item) => (
            <article key={item} aria-hidden="true" className="grid overflow-hidden rounded-2xl border border-slate-200 bg-white md:grid-cols-[220px_1fr]">
              <SkeletonImage className="h-48 w-full rounded-none md:h-full" />
              <div className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 space-y-3"><SkeletonHeading className="h-6 w-2/3" /><SkeletonBlock className="h-3 w-1/3 rounded-full" /></div>
                  <SkeletonBlock className="h-6 w-20 rounded-full" />
                </div>
                <SkeletonParagraph lines={2} />
                <div className="flex gap-3"><SkeletonBlock className="h-10 w-32 rounded-full" /><SkeletonBlock className="h-10 w-32 rounded-full" /></div>
              </div>
            </article>
          ))}
        </LoadingRegion>
      ) : error ? null : properties.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Building2 className="mx-auto text-slate-400" size={30} />
          <h2 className="mt-4 text-xl font-bold text-slate-900">No properties yet</h2>
          <p className="mt-2 text-sm text-slate-500">Start by adding your first boarding property.</p>
          <Link to="/owner/properties/new" className={`${primaryButtonClass} mt-5`}><Plus size={16} /> Add New Property</Link>
        </div>
      ) : (
        <div className="content-fade-in grid gap-5">
          {properties.map((property) => (
            <article key={property.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="grid gap-4 md:grid-cols-[220px_1fr]">
                <div className="h-full min-h-[180px] bg-slate-100">
                  {property.images[0] ? (
                    <PropertyPlaceholder imageUrl={property.images[0]} alt={property.propertyName} className="h-full min-h-[180px] w-full rounded-none" />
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
