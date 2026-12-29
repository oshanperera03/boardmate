import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, Building2, Filter, MapPin, MessageCircle, Phone, RotateCcw, Search, SlidersHorizontal, Sparkles, Star, X } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { PropertyPlaceholder } from '../../components/properties/PropertyPlaceholder'
import { Alert, ContentFadeIn, LoadingRegion, PageTitle, primaryButtonClass, PropertyDetailsSkeleton, secondaryButtonClass, SkeletonBlock, SkeletonBoardingCard, SkeletonHeading, SkeletonImage, SkeletonParagraph, StatusPill } from '../../components/common/UI'
import { campusOptions } from '../../constants/campuses'
import { useAuth } from '../../contexts/AuthContext'
import { getStudentBookings } from '../../services/bookings/bookingService'
import { getAvailableRooms, getAvailableRoomsForProperty, getDiscoverableProperties, getDiscoverableProperty } from '../../services/discovery/discoveryService'
import { getFeaturedPropertyIds } from '../../services/featuredListings/featuredListingService'
import { getProOwnerContact, recordPropertyAnalyticsEvent, type ProOwnerContact } from '../../services/pro/proService'
import { getPropertyRatingSummaries, getPropertyReviews, savePropertyReview } from '../../services/reviews/reviewService'
import { getOwnerProperties } from '../../services/properties/propertyService'
import { getOwnerRooms } from '../../services/rooms/roomService'
import type { PropertyRatingSummary } from '../../services/reviews/reviewService'
import type { PropertyReview } from '../../types/review'
import type { BookingDocument } from '../../types/booking'
import type { PropertyDocument } from '../../types/property'
import type { RoomAvailabilityStatus, RoomDocument, RoomFacility, RoomGenderPolicy, RoomType } from '../../types/room'
import { haversineDistanceKm } from '../../utils/distance'
import { formatCampusDistanceRange, formatNearbyCampusDistances, getCampusDistanceRange, getNearbyCampusNames } from '../../utils/propertyLocation'
import { getAppErrorMessage } from '../../utils/validation'

const campuses = [
  { value: 'SLIIT Malabe', label: 'SLIIT Malabe', latitude: 6.9147, longitude: 79.9724 },
  { value: 'University of Moratuwa', label: 'University of Moratuwa', latitude: 6.7969, longitude: 79.9001 },
  { value: 'University of Colombo', label: 'University of Colombo', latitude: 6.9003, longitude: 79.8583 },
  { value: 'University of Kelaniya', label: 'University of Kelaniya', latitude: 6.9747, longitude: 79.9153 },
  { value: 'University of Sri Jayewardenepura', label: 'University of Sri Jayewardenepura', latitude: 6.8528, longitude: 79.9071 },
  { value: 'University of Peradeniya', label: 'University of Peradeniya', latitude: 7.2547, longitude: 80.5974 },
  { value: 'University of Ruhuna', label: 'University of Ruhuna', latitude: 5.941, longitude: 80.576 },
]

const priceRanges = [
  { value: '0-10000', label: 'Below Rs. 10,000', min: 0, max: 9999 },
  { value: '10000-15000', label: 'Rs. 10,000–15,000', min: 10000, max: 15000 },
  { value: '15000-20000', label: 'Rs. 15,000–20,000', min: 15000, max: 20000 },
  { value: '20000-30000', label: 'Rs. 20,000–30,000', min: 20000, max: 30000 },
  { value: '30000+', label: 'Above Rs. 30,000', min: 30000, max: Number.POSITIVE_INFINITY },
]

const roomTypes: Array<{ value: RoomType; label: string }> = [
  { value: 'single', label: 'Single room' },
  { value: 'double', label: 'Double room' },
  { value: 'triple', label: 'Triple room' },
  { value: 'shared', label: 'Shared room' },
  { value: 'other', label: 'Other' },
]

const roomFacilities: Array<{ value: FacilityFilter; label: string }> = [
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'bed', label: 'Bed' },
  { value: 'mattress', label: 'Mattress' },
  { value: 'wardrobe', label: 'Wardrobe' },
  { value: 'study_table', label: 'Study table' },
  { value: 'chair', label: 'Chair' },
  { value: 'air_conditioning', label: 'Air conditioning' },
  { value: 'fan', label: 'Fan' },
  { value: 'attached_bathroom', label: 'Attached bathroom' },
  { value: 'shared_bathroom', label: 'Shared bathroom' },
  { value: 'parking', label: 'Parking' },
  { value: 'meals', label: 'Meals' },
  { value: 'water', label: 'Water facilities' },
  { value: 'balcony', label: 'Balcony' },
  { value: 'other', label: 'Other' },
]

type GenderFilter = 'all' | RoomGenderPolicy
type DistanceFilter = 'any' | '1' | '3' | '5' | '10'
type FacilityFilter = RoomFacility | 'parking' | 'meals' | 'water'

function roomStatusTone(status: RoomAvailabilityStatus): 'green' | 'amber' | 'red' | 'slate' {
  return status === 'available' ? 'green' : status === 'occupied' ? 'red' : 'slate'
}

function roomStatusLabel(status: RoomAvailabilityStatus): string {
  return status.replaceAll('_', ' ')
}

function roomTypeLabel(type: RoomType): string {
  return roomTypes.find((option) => option.value === type)?.label || type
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

function propertyFacilities(property: PropertyDocument): string[] {
  return property.facilities.map((facility) => facility === 'meals_provided' ? 'meals' : facility)
}

function roomHasFacility(room: RoomDocument, property: PropertyDocument, facility: FacilityFilter): boolean {
  const roomFacility: RoomFacility | null = facility === 'parking' || facility === 'meals' || facility === 'water' ? null : facility
  return (roomFacility !== null && room.facilities.includes(roomFacility)) || propertyFacilities(property).includes(facility)
}

function roomMatchesGender(room: RoomDocument, property: PropertyDocument, gender: GenderFilter): boolean {
  if (gender === 'all') return true
  const propertyAllows = property.genderPolicy === 'mixed' || property.genderPolicy === gender
  const roomAllows = room.genderPolicy === 'mixed' || room.genderPolicy === gender
  return propertyAllows && roomAllows
}

function distanceFor(property: PropertyDocument, campusValue: string): number | null {
  const campus = campuses.find((item) => item.value === campusValue)
  const latitude = property.location.latitude
  const longitude = property.location.longitude
  if (!campus || typeof latitude !== 'number' || typeof longitude !== 'number') return null
  return haversineDistanceKm(campus.latitude, campus.longitude, latitude, longitude)
}

function PropertyGallery({ property }: { property: PropertyDocument }) {
  if (property.images.length === 0) return <PropertyPlaceholder />
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {property.images.map((image, index) => (
        <PropertyPlaceholder
          key={image}
          imageUrl={image}
          alt={`${property.propertyName} photo ${index + 1}`}
          className={`h-40 w-full ${index === 0 && property.images.length > 1 ? 'sm:col-span-2 sm:h-64' : ''}`}
        />
      ))}
    </div>
  )
}

export function StudentSearchPage() {
  const { profile } = useAuth()
  const [properties, setProperties] = useState<PropertyDocument[]>([])
  const [rooms, setRooms] = useState<RoomDocument[]>([])
  const [featuredPropertyIds, setFeaturedPropertyIds] = useState<string[]>([])
  const [ratingSummaries, setRatingSummaries] = useState<Record<string, PropertyRatingSummary>>({})
  const [loading, setLoading] = useState(true)
  const [resultsLoadFailed, setResultsLoadFailed] = useState(false)
  const [featuredLoading, setFeaturedLoading] = useState(true)
  const [featuredLoadFailed, setFeaturedLoadFailed] = useState(false)
  const [ratingsLoading, setRatingsLoading] = useState(true)
  const [ratingsLoadFailed, setRatingsLoadFailed] = useState(false)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [campus, setCampus] = useState('')
  const [gender, setGender] = useState<GenderFilter>('all')
  const [priceRange, setPriceRange] = useState('')
  const [roomType, setRoomType] = useState('')
  const [distance, setDistance] = useState<DistanceFilter>('any')
  const [selectedFacilities, setSelectedFacilities] = useState<FacilityFilter[]>([])
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  useEffect(() => {
    async function loadSearchData() {
      try {
        const [propertyItems, roomItems] = await Promise.all([
          getDiscoverableProperties(),
          getAvailableRooms(),
        ])
        setProperties(propertyItems)
        setRooms(roomItems)
        void getFeaturedPropertyIds()
          .then(setFeaturedPropertyIds)
          .catch(() => { setFeaturedLoadFailed(true) })
          .finally(() => setFeaturedLoading(false))
        void getPropertyRatingSummaries(propertyItems.flatMap((property) => property.id ? [property.id] : []))
          .then(setRatingSummaries)
          .catch(() => { setRatingsLoadFailed(true) })
          .finally(() => setRatingsLoading(false))
      } catch (issue) {
        setResultsLoadFailed(true)
        setError(getAppErrorMessage(issue))
      } finally {
        setLoading(false)
      }
    }

    void loadSearchData()
  }, [profile?.uid])

  const featuredPropertyIdSet = useMemo(() => new Set(featuredPropertyIds), [featuredPropertyIds])

  const results = useMemo(() => {
    const selectedRange = priceRanges.find((range) => range.value === priceRange)
    const minimum = selectedRange?.min ?? 0
    const maximum = selectedRange?.max ?? Number.POSITIVE_INFINITY
    const normalizedSearch = search.trim().toLowerCase()
    const roomsByPropertyId = new Map<string, RoomDocument[]>()
    for (const room of rooms) {
      const propertyRooms = roomsByPropertyId.get(room.propertyId) || []
      propertyRooms.push(room)
      roomsByPropertyId.set(room.propertyId, propertyRooms)
    }

    return properties.map((property) => {
      const propertyRooms = roomsByPropertyId.get(property.id || '') || []
      const matchingRooms = propertyRooms.filter((room) => {
        const nearbyCampusNames = getNearbyCampusNames(property.location)
        const searchable = `${property.propertyName} ${property.location.city} ${property.location.address} ${nearbyCampusNames.join(' ')}`.toLowerCase()
        const campusMatches = !campus || nearbyCampusNames.some((name) => name.toLowerCase().includes(campus.toLowerCase()))
        const selectedDistance = distanceFor(property, campus)
        const selectedCampusRange = campus ? getCampusDistanceRange(property.location, campus) : undefined
        const distanceMatches = distance === 'any'
          || (selectedCampusRange
            ? selectedCampusRange.minKm <= Number(distance)
            : !campus && property.location.nearbyCampuses?.length
              ? property.location.nearbyCampuses.some((range) => range.minKm <= Number(distance))
              : selectedDistance === null || selectedDistance <= Number(distance))
        return (!normalizedSearch || searchable.includes(normalizedSearch))
          && campusMatches
          && roomMatchesGender(room, property, gender)
          && room.monthlyPrice >= minimum
          && room.monthlyPrice <= maximum
          && (!roomType || room.roomType === roomType)
          && distanceMatches
          && selectedFacilities.every((facility) => roomHasFacility(room, property, facility))
      })
      return { property, rooms: matchingRooms, distance: distanceFor(property, campus) }
    }).filter((result) => result.rooms.length > 0)
      .sort((first, second) =>
        Number(featuredPropertyIdSet.has(second.property.id || ''))
        - Number(featuredPropertyIdSet.has(first.property.id || '')),
      )
  }, [campus, distance, featuredPropertyIdSet, gender, priceRange, properties, roomType, rooms, search, selectedFacilities])

  function toggleFacility(facility: FacilityFilter) {
    setSelectedFacilities((current) => current.includes(facility) ? current.filter((item) => item !== facility) : [...current, facility])
  }

  const activeFilterCount = [
    campus,
    gender !== 'all',
    priceRange,
    roomType,
    distance !== 'any',
    selectedFacilities.length > 0,
  ].filter(Boolean).length

  function resetFilters() {
    setSearch('')
    setCampus('')
    setGender('all')
    setPriceRange('')
    setRoomType('')
    setDistance('any')
    setSelectedFacilities([])
  }

  const filterControls = (
    <>
      <div className="relative">
        <Search className="absolute left-3 top-3 size-4 text-slate-400" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or location" className="h-11 w-full rounded-xl border border-[#e8e1d8] bg-white pl-9 pr-3 text-sm outline-none transition focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/10" />
      </div>
      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">Campus
        <select value={campus} onChange={(event) => setCampus(event.target.value)} className="h-11 rounded-xl border border-[#e8e1d8] bg-white px-3 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/10">
          <option value="">All campuses</option>{campusOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">Suitable for
        <select value={gender} onChange={(event) => setGender(event.target.value as GenderFilter)} className="h-11 rounded-xl border border-[#e8e1d8] bg-white px-3 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/10">
          <option value="all">Any gender</option><option value="boys">Boys</option><option value="girls">Girls</option><option value="mixed">Mixed</option>
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">Monthly budget
        <select value={priceRange} onChange={(event) => setPriceRange(event.target.value)} className="h-11 rounded-xl border border-[#e8e1d8] bg-white px-3 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/10">
          <option value="">Any budget</option>{priceRanges.map((range) => <option key={range.value} value={range.value}>{range.label}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">Room type
        <select value={roomType} onChange={(event) => setRoomType(event.target.value)} className="h-11 rounded-xl border border-[#e8e1d8] bg-white px-3 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/10">
          <option value="">Any room type</option>{roomTypes.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-semibold text-slate-700">Distance from campus
        <select value={distance} onChange={(event) => setDistance(event.target.value as DistanceFilter)} className="h-11 rounded-xl border border-[#e8e1d8] bg-white px-3 font-normal outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/10">
          <option value="any">Any distance</option><option value="1">Within 1 km</option><option value="3">Within 3 km</option><option value="5">Within 5 km</option><option value="10">Within 10 km</option>
        </select>
      </label>
      <details className="group rounded-xl border border-slate-200 px-3 py-3">
        <summary className="cursor-pointer list-none text-sm font-semibold text-slate-700">Facilities <span className="ml-1 text-slate-400">({selectedFacilities.length} selected)</span></summary>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {roomFacilities.map((facility) => <label key={facility.value} className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={selectedFacilities.includes(facility.value)} onChange={() => toggleFacility(facility.value)} className="size-4 rounded accent-[#c85d3b]" /> {facility.label}</label>)}
        </div>
      </details>
      {activeFilterCount > 0 && <button type="button" onClick={resetFilters} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-[#a95636] transition hover:bg-[#fff8f1]"><RotateCcw size={15} /> Clear filters</button>}
    </>
  )
  return (
    <>
      <div className="mb-8 rounded-[24px] border border-[#eadfd3] bg-[#f7f1e8] px-6 py-8 text-[#242323] shadow-[0_12px_35px_rgba(62,48,37,0.06)] sm:px-9 sm:py-10">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#ad5a39]">Find your place near campus</p>
        <div className="mt-3 flex flex-wrap items-end gap-5">
          <div><h1 className="font-serif text-3xl leading-tight tracking-tight sm:text-4xl">A good place changes everything.</h1><p className="mt-2 max-w-xl text-sm leading-6 text-[#6c6259]">Browse approved boardings with rooms that are ready for students.</p></div>
        </div>
      </div>
      {error && <div className="mb-5"><Alert>{error}</Alert></div>}
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <aside className="hidden h-fit rounded-[20px] border border-[#eee4d8] bg-white p-5 shadow-[0_8px_30px_rgba(62,48,37,0.04)] lg:block">
          <div className="flex items-center justify-between"><div className="flex items-center gap-2 font-bold text-[#242323]"><Filter size={17} /> Refine search</div>{activeFilterCount > 0 && <span className="grid size-6 place-items-center rounded-full bg-[#fff0e6] text-xs font-bold text-[#a95636]">{activeFilterCount}</span>}</div>
          <div className="mt-5 grid gap-4">{filterControls}</div>
        </aside>
        <main className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">{loading ? <><span role="status" className="sr-only">Loading boarding results</span><SkeletonBlock as="span" className="h-4 w-36 rounded-full align-middle" /></> : resultsLoadFailed ? 'Results unavailable' : <><strong className="text-slate-900">{results.length}</strong> {results.length === 1 ? 'boarding' : 'boardings'} to explore</>}</p>
            <button type="button" onClick={() => setMobileFiltersOpen(true)} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[#e8e1d8] bg-white px-3.5 text-sm font-semibold text-[#514a44] shadow-sm lg:hidden"><SlidersHorizontal size={16} /> Filters{activeFilterCount > 0 && <span className="grid size-5 place-items-center rounded-full bg-[#c85d3b] text-[11px] text-white">{activeFilterCount}</span>}</button>
            {campus && <span className="hidden text-xs text-slate-400 sm:inline">Distance shown when location data is available</span>}
          </div>
          {mobileFiltersOpen && <div className="fixed inset-0 z-50 lg:hidden">
            <button type="button" className="absolute inset-0 bg-slate-950/45" onClick={() => setMobileFiltersOpen(false)} aria-label="Close filters" />
            <section role="dialog" aria-modal="true" aria-labelledby="mobile-filters-title" className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-[#faf9f6] shadow-2xl">
              <header className="flex items-center justify-between border-b border-[#eee8df] px-5 py-4"><div><p className="text-xs font-bold uppercase tracking-widest text-[#ad5a39]">Personalize</p><h2 id="mobile-filters-title" className="mt-1 text-lg font-bold text-[#242323]">Filters</h2></div><button type="button" onClick={() => setMobileFiltersOpen(false)} className="grid size-10 place-items-center rounded-full hover:bg-[#faf6f0]" aria-label="Close filters"><X size={20} /></button></header>
              <div className="flex-1 overflow-y-auto p-5"><div className="grid gap-4">{filterControls}</div></div>
              <footer className="border-t border-slate-200 bg-white p-4"><button type="button" onClick={() => setMobileFiltersOpen(false)} className={`${primaryButtonClass} w-full`}>{loading ? <><span role="status" className="sr-only">Loading results</span><SkeletonBlock as="span" className="mx-auto h-4 w-28 rounded-full" /></> : resultsLoadFailed ? 'Results unavailable' : `Show ${results.length} ${results.length === 1 ? 'place' : 'places'}`}</button></footer>
            </section>
          </div>}
          {loading ? (
            <LoadingRegion label="Loading boarding results" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((item) => <SkeletonBoardingCard key={item} />)}
            </LoadingRegion>
          ) : resultsLoadFailed ? null : results.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Building2 className="mx-auto text-slate-400" size={32} />
              <h2 className="mt-4 text-xl font-bold text-slate-900">No matching boarding places</h2>
              <p className="mt-2 text-sm text-slate-500">Try widening your search or removing one of the filters.</p>
              {activeFilterCount > 0 && <button type="button" onClick={resetFilters} className={`${secondaryButtonClass} mt-5`}><RotateCcw size={15} /> Clear filters</button>}
            </div>
          ) : (
            <div className="content-fade-in grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {results.map(({ property, rooms: matchingRooms, distance: propertyDistance }) => {
                const lowestPrice = Math.min(...matchingRooms.map((room) => room.monthlyPrice))
                const spaces = matchingRooms.reduce((total, room) => total + room.availableSpaces, 0)
                const selectedCampusRange = campus ? getCampusDistanceRange(property.location, campus) : undefined
                const distanceLabel = selectedCampusRange
                  ? formatCampusDistanceRange(selectedCampusRange)
                  : propertyDistance === null
                    ? formatNearbyCampusDistances(property.location)
                    : `${propertyDistance.toFixed(1)} km`
                const propertyDetailPath = profile?.role === 'student'
                  ? `/student/properties/${property.id}`
                  : `/boardings/${property.id}`
                return (
                  <Link key={property.id} to={propertyDetailPath} className="group block rounded-[24px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c85d3b] focus-visible:ring-offset-2">
                    <article className={`overflow-hidden rounded-[24px] border bg-white shadow-[0_8px_30px_rgba(27,39,35,0.04)] transition duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_18px_50px_rgba(27,39,35,0.12)] ${featuredPropertyIdSet.has(property.id || '') ? 'border-[#d36a45]/60 ring-1 ring-[#d36a45]/20' : 'border-[#e7e5df]'}`}>
                    <div className="relative overflow-hidden">
                      <PropertyPlaceholder imageUrl={property.images[0]} alt={property.propertyName} />
                      <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold capitalize text-slate-800 shadow-sm">{property.genderPolicy} boarding</span>
                      {featuredLoading ? <SkeletonBlock className="absolute right-4 top-4 h-6 w-20 rounded-full" /> : !featuredLoadFailed && featuredPropertyIdSet.has(property.id || '') && <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-[#242323] px-3 py-1.5 text-xs font-semibold text-amber-300 shadow-sm"><Sparkles size={12} /> Pro</span>}
                    </div>
                    <div className="p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-slate-900">{property.propertyName}</h2>
                          </div>
                          <p className="mt-1 flex items-center gap-1 text-sm text-slate-500"><MapPin size={14} /> {property.location.city}</p>
                          {ratingsLoading ? (
                            <div className="mt-2"><SkeletonBlock className="h-4 w-28 rounded-full" /></div>
                          ) : ratingsLoadFailed ? (
                            <p className="mt-2 text-xs text-slate-500">Rating unavailable</p>
                          ) : (
                            <div className="mt-2 flex items-center gap-1.5 text-sm" aria-label={ratingSummaries[property.id || ''] ? `Rated ${ratingSummaries[property.id || ''].averageRating.toFixed(1)} out of 5 from ${ratingSummaries[property.id || ''].reviewCount} reviews` : 'No reviews yet'}>
                              <Star size={15} className="fill-[#c85d3b] text-[#c85d3b]" />
                              <span className="font-semibold text-slate-800">{ratingSummaries[property.id || '']?.averageRating.toFixed(1) || 'New'}</span>
                              <span className="text-xs text-slate-500">({ratingSummaries[property.id || '']?.reviewCount ?? 0} reviews)</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-600">{property.description}</p>
                      <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                        <div><p className="text-xs text-slate-500">Monthly from</p><p className="mt-1 font-semibold">{formatPrice(lowestPrice)}</p></div>
                        <div><p className="text-xs text-slate-500">Spaces open</p><p className="mt-1 font-semibold text-[#a95636]">{spaces}</p></div>
                        <div><p className="text-xs text-slate-500">Campuses</p><p className="mt-1 line-clamp-2 font-semibold">{getNearbyCampusNames(property.location).join(', ') || 'Not specified'}</p></div>
                        <div><p className="text-xs text-slate-500">Distance</p><p className="mt-1 font-semibold">{distanceLabel}</p></div>
                      </div>
                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                        <span className="text-xs capitalize text-slate-500">{property.genderPolicy} · {matchingRooms.length} room{matchingRooms.length === 1 ? '' : 's'}</span>
                        <ArrowRight size={16} aria-hidden="true" className="text-[#a95636] transition-transform group-hover:translate-x-1" />
                      </div>
                    </div>
                    </article>
                  </Link>
                )
              })}
            </div>
          )}
        </main>
      </div>
    </>
  )
}

export function StudentPropertyDetailsPage({ ownerPreview = false }: { ownerPreview?: boolean }) {
  const { propertyId } = useParams()
  return <StudentPropertyDetailsContent key={`${propertyId || ''}:${ownerPreview}`} propertyId={propertyId} ownerPreview={ownerPreview} />
}

function StudentPropertyDetailsContent({ propertyId, ownerPreview }: { propertyId: string | undefined; ownerPreview: boolean }) {
  const { profile } = useAuth()
  const [property, setProperty] = useState<PropertyDocument | null>(null)
  const [rooms, setRooms] = useState<RoomDocument[]>([])
  const [reviews, setReviews] = useState<PropertyReview[]>([])
  const [bookings, setBookings] = useState<BookingDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [roomsLoading, setRoomsLoading] = useState(true)
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [bookingsLoading, setBookingsLoading] = useState(true)
  const [error, setError] = useState('')
  const [roomsError, setRoomsError] = useState('')
  const [reviewsError, setReviewsError] = useState('')
  const [bookingsError, setBookingsError] = useState('')
  const [rating, setRating] = useState(0)
  const [reviewText, setReviewText] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewMessage, setReviewMessage] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [showAllReviews, setShowAllReviews] = useState(false)
  const [proContact, setProContact] = useState<ProOwnerContact | null>(null)
  useEffect(() => {
    if (!propertyId || (ownerPreview && !profile?.uid)) return
    let active = true
    void (async () => {
      try {
        const propertyItem = ownerPreview && profile?.uid
          ? (await getOwnerProperties(profile.uid)).find((item) => item.id === propertyId) ?? null
          : await getDiscoverableProperty(propertyId)
        if (!active) return
        setProperty(propertyItem)
        setLoading(false)
        if (!propertyItem) return

        if (!ownerPreview && profile?.uid) {
          void recordPropertyAnalyticsEvent(propertyId, 'view')
          void getProOwnerContact(propertyId).then((contact) => {
            if (active) setProContact(contact)
          })
        }

        const roomRequest = ownerPreview && profile?.uid
          ? getOwnerRooms(profile.uid).then((items) => items.filter((room) =>
              room.propertyId === propertyId
              && room.isActive
              && room.availableSpaces > 0
              && room.availabilityStatus === 'available',
            ))
          : getAvailableRoomsForProperty(propertyId)
        void roomRequest
          .then((items) => { if (active) setRooms(items) })
          .catch((issue: unknown) => { if (active) setRoomsError(getAppErrorMessage(issue)) })
          .finally(() => { if (active) setRoomsLoading(false) })

        void getPropertyReviews(propertyId)
          .then((items) => {
            if (!active) return
            setReviews(items)
            const ownReview = profile?.uid ? items.find((review) => review.studentId === profile.uid) : undefined
            if (ownReview) {
              setRating(ownReview.rating)
              setReviewText(ownReview.comment)
            }
          })
          .catch((issue: unknown) => { if (active) setReviewsError(getAppErrorMessage(issue)) })
          .finally(() => { if (active) setReviewsLoading(false) })

        const bookingRequest = ownerPreview || !profile?.uid ? Promise.resolve([] as BookingDocument[]) : getStudentBookings(profile.uid)
        void bookingRequest
          .then((items) => { if (active) setBookings(items) })
          .catch((issue: unknown) => { if (active) setBookingsError(getAppErrorMessage(issue)) })
          .finally(() => { if (active) setBookingsLoading(false) })
      } catch (issue) {
        if (active) setError(getAppErrorMessage(issue))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [ownerPreview, profile?.uid, propertyId])

  const completedBookings = bookings.filter((booking) =>
    booking.propertyId === propertyId && booking.bookingStatus === 'completed' && booking.paymentConfirmed === true,
  )
  const ownReview = reviews.find((review) => review.studentId === profile?.uid)
  const averageRating = reviews.length
    ? reviews.reduce((total, review) => total + review.rating, 0) / reviews.length
    : 0
  const visibleReviews = showAllReviews ? reviews : reviews.slice(0, 1)

  async function handleReviewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile || !propertyId || completedBookings.length === 0) return
    setReviewError('')
    setReviewMessage('')
    setSavingReview(true)
    let reviewSaved = false
    try {
      await savePropertyReview({
        propertyId,
        bookingId: ownReview?.bookingId ?? completedBookings[0].bookingId,
        studentName: profile.fullName,
        rating,
        comment: reviewText,
        existingReview: ownReview,
      })
      reviewSaved = true
      const updatedReviews = await getPropertyReviews(propertyId)
      setReviews(updatedReviews)
      setReviewMessage(ownReview ? 'Your review has been updated.' : 'Thanks for sharing your experience.')
    } catch (issue) {
      const message = getAppErrorMessage(issue)
      setReviewError(reviewSaved
        ? `Your review was saved, but could not be reloaded. Refresh the page to see it. ${message}`
        : `${message} The review may be unavailable until the Supabase database setup is complete or your booking is confirmed as completed.`)
    } finally {
      setSavingReview(false)
    }
  }

  if (loading) return <PropertyDetailsSkeleton />
  if (error) return <Alert>{error}</Alert>
  if (!property) return <Alert>This property is not available.</Alert>
  return (
    <ContentFadeIn>
      {ownerPreview && property.approvalStatus !== 'approved' && (
        <div className="mb-5"><Alert type="info">This listing is not currently visible to students because its approval status is {property.approvalStatus}.</Alert></div>
      )}
      <PageTitle
        eyebrow={ownerPreview ? 'Student view preview' : 'Student workspace'}
        title={property.propertyName}
        description={ownerPreview ? 'This is how students see your approved property listing.' : 'Approved boarding property details and rooms currently accepting occupants.'}
        action={<Link to={ownerPreview ? '/owner/profile' : profile?.role === 'student' ? '/student/search' : '/boardings'} className={secondaryButtonClass}>{ownerPreview ? 'Back to my profile' : 'Back to search'}</Link>}
      />
      <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <PropertyGallery property={property} />
          <h2 className="mt-5 text-xl font-bold text-slate-900">Property information</h2>
          <dl className="mt-5 grid gap-4 text-sm">
            <div><dt className="text-slate-500">Location</dt><dd className="mt-1 font-semibold">{property.location.address}, {property.location.city}</dd></div>
            <div><dt className="text-slate-500">Nearby campuses</dt><dd className="mt-1 font-semibold">{getNearbyCampusNames(property.location).join(', ') || 'Not specified'}</dd></div>
            <div><dt className="text-slate-500">Distance ranges</dt><dd className="mt-1 font-semibold">{formatNearbyCampusDistances(property.location)}</dd></div>
            <div><dt className="text-slate-500">Gender policy</dt><dd className="mt-1 font-semibold capitalize">{property.genderPolicy}</dd></div>
            <div><dt className="text-slate-500">Facilities</dt><dd className="mt-1 capitalize">{property.facilities.map((facility) => facility.replaceAll('_', ' ')).join(', ') || 'Not specified'}</dd></div>
          </dl>
          {!ownerPreview && proContact && (
            <div className="mt-5 rounded-xl border border-[#e6c6b3] bg-[#fff8f1] p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#a95636]">
                <Sparkles size={14} /> Direct Contact · BoardMate Pro
              </div>
              {proContact.name && <p className="mt-1 text-sm font-semibold text-slate-900">{proContact.name}</p>}
              <p className="mt-1 text-xs text-slate-600">This Pro owner enables direct messaging without waiting for a booking request.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(proContact.whatsapp || proContact.phone) && (
                  <a
                    href={`https://wa.me/${(proContact.whatsapp || proContact.phone || '').replace(/[^\d]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => { if (propertyId) void recordPropertyAnalyticsEvent(propertyId, 'whatsapp_click') }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                  >
                    <MessageCircle size={14} /> WhatsApp
                  </a>
                )}
                {proContact.phone && (
                  <a
                    href={`tel:${proContact.phone}`}
                    onClick={() => { if (propertyId) void recordPropertyAnalyticsEvent(propertyId, 'call_click') }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#242323] px-3.5 text-xs font-semibold text-white transition hover:bg-[#3a3836]"
                  >
                    <Phone size={14} /> Call owner
                  </a>
                )}
              </div>
            </div>
          )}
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-slate-900">{ownerPreview ? 'Reviews' : 'Rate this property'}</h3>
              {reviewsLoading ? (
                <LoadingRegion label="Loading property rating"><SkeletonBlock className="h-5 w-28 rounded-full" /></LoadingRegion>
              ) : reviewsError ? (
                <span className="text-xs text-slate-500">Rating unavailable</span>
              ) : (
                <div className="flex items-center gap-2" aria-label={reviews.length ? `Rated ${averageRating.toFixed(1)} out of 5 from ${reviews.length} reviews` : 'No reviews yet'}>
                  <Star size={17} className="fill-amber-400 text-amber-400" />
                  <span className="font-bold text-slate-900">{reviews.length ? averageRating.toFixed(1) : '—'}</span>
                  <span className="text-xs text-slate-500">({reviews.length} {reviews.length === 1 ? 'review' : 'reviews'})</span>
                </div>
              )}
            </div>
            {reviewsLoading || (!ownerPreview && bookingsLoading) ? (
              <LoadingRegion label="Loading review information" className="rounded-xl bg-slate-50 p-4">
                <SkeletonBlock className="h-4 w-40 rounded-full" />
                <SkeletonParagraph lines={2} className="mt-3" />
                {!ownerPreview && <SkeletonBlock className="mt-4 h-10 w-full rounded-lg" />}
              </LoadingRegion>
            ) : reviewsError || (!ownerPreview && bookingsError) ? (
              <Alert>{reviewsError || bookingsError}</Alert>
            ) : ownerPreview ? (
              reviews.length === 0 && <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">Students have not reviewed this property yet.</div>
            ) : completedBookings.length > 0 ? (
              <form onSubmit={(event) => void handleReviewSubmit(event)} className="rounded-xl bg-slate-50 p-4">
                <h4 className="font-bold text-slate-900">{ownReview ? 'Edit your review' : 'Share your experience'}</h4>
                <p className="mt-1 text-sm text-slate-500">Only students with a completed stay can leave a review.</p>
                <fieldset className="mt-4">
                  <legend className="text-sm font-semibold text-slate-700">Your rating</legend>
                  <div className="mt-2 flex gap-1" role="group" aria-label="Choose a rating from 1 to 5 stars">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setRating(value)}
                        aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                        aria-pressed={rating === value}
                        className="rounded p-1 text-amber-500 focus:outline-none focus:ring-2 focus:ring-[#d36a45]"
                      >
                        <Star size={25} className={value <= rating ? 'fill-amber-400' : 'fill-transparent'} />
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label htmlFor="property-review" className="mt-4 block text-sm font-semibold text-slate-700">Your review</label>
                <textarea
                  id="property-review"
                  value={reviewText}
                  onChange={(event) => setReviewText(event.target.value)}
                  rows={4}
                  minLength={10}
                  maxLength={1000}
                  required
                  placeholder="What was your stay like?"
                  className="mt-2 w-full rounded-lg border border-[#e8e1d8] bg-white px-3.5 py-3 text-sm outline-none focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15"
                />
                <p className="mt-1 text-right text-xs text-slate-400">{reviewText.length}/1,000</p>
                {reviewError && <div className="mt-3"><Alert>{reviewError}</Alert></div>}
                {reviewMessage && <div className="mt-3"><Alert type="success">{reviewMessage}</Alert></div>}
                <button type="submit" disabled={savingReview || rating === 0} className={`${primaryButtonClass} mt-4 w-full`}>
                  {savingReview ? 'Saving review…' : ownReview ? 'Update review' : 'Submit review'}
                </button>
              </form>
            ) : (
              <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                Complete a stay at this property to share a rating and review.
              </div>
            )}
          </div>
        </section>
        <div className="space-y-5">
          <section id="property-reviews" className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Reviews</h2>
                <p className="mt-0.5 text-[11px] text-slate-500">Experiences from students who stayed here.</p>
              </div>
              {reviewsLoading ? <SkeletonBlock className="h-4 w-20 rounded-full" /> : reviewsError ? <span className="text-xs text-slate-500">Unavailable</span> : (
                <div className="flex items-center gap-1.5" aria-label={reviews.length ? `Rated ${averageRating.toFixed(1)} out of 5 from ${reviews.length} reviews` : 'No reviews yet'}>
                  <Star size={15} className="fill-amber-400 text-amber-400" />
                  <span className="text-sm font-bold text-slate-900">{reviews.length ? averageRating.toFixed(1) : '—'}</span>
                  <span className="text-[11px] text-slate-500">({reviews.length})</span>
                </div>
              )}
            </div>
            <div id="property-review-list" className="mt-3 grid content-start gap-2">
              {reviewsLoading ? (
                <LoadingRegion label="Loading property reviews" className="rounded-lg border border-slate-200 p-3">
                  <SkeletonBlock className="h-4 w-36 rounded-full" />
                  <SkeletonParagraph lines={2} className="mt-2" />
                </LoadingRegion>
              ) : reviewsError ? (
                <Alert>{reviewsError}</Alert>
              ) : reviews.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">No reviews yet.</div>
              ) : visibleReviews.map((review) => (
                <article key={review.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{review.studentName}</p>
                    <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <Star key={value} size={13} className={value <= review.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'} />
                      ))}
                    </div>
                  </div>
                  <p className={`mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-600 ${showAllReviews ? '' : 'line-clamp-2'}`}>{review.comment}</p>
                  <p className="mt-1 text-[10px] text-slate-400">{review.createdAt ? new Date(review.createdAt).toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' }) : 'Recently'}</p>
                </article>
              ))}
            </div>
            {reviews.length > 1 && (
              <button
                type="button"
                onClick={() => setShowAllReviews((showing) => !showing)}
                aria-expanded={showAllReviews}
                aria-controls="property-review-list"
                className={`${secondaryButtonClass} mt-2 min-h-8 px-3 py-1 text-xs`}
              >
                {showAllReviews ? 'See fewer reviews' : `See more reviews (${reviews.length - 1})`}
              </button>
            )}
          </section>
          <section aria-labelledby="available-rooms-heading">
          <div className="mb-4 flex items-center justify-between">
            <h2 id="available-rooms-heading" className="text-xl font-bold text-slate-900">Available rooms</h2>
            {roomsLoading ? <SkeletonBlock className="h-4 w-16 rounded-full" /> : roomsError ? <span className="text-xs text-slate-500">Unavailable</span> : <span className="text-sm text-slate-500">{rooms.length} found</span>}
          </div>
          {roomsLoading ? (
          <LoadingRegion label="Loading available rooms" className="grid gap-4 lg:grid-cols-2">
            {[1, 2].map((item) => (
              <article key={item} aria-hidden="true" className="rounded-2xl border border-slate-200 bg-white p-5">
                <SkeletonImage className="mb-4 h-48 w-full rounded-xl" />
                <div className="flex items-start justify-between gap-3"><div className="flex-1 space-y-3"><SkeletonHeading className="h-5 w-2/3" /><SkeletonBlock className="h-3 w-1/2 rounded-full" /></div><SkeletonBlock className="h-6 w-24 rounded-full" /></div>
                <div className="mt-4 grid grid-cols-2 gap-3">{[1, 2, 3, 4].map((field) => <SkeletonBlock key={field} className="h-10 rounded-lg" />)}</div>
                <SkeletonParagraph lines={2} className="mt-4" />
              </article>
            ))}
          </LoadingRegion>
          ) : roomsError ? (
          <Alert>{roomsError}</Alert>
          ) : rooms.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No rooms currently have available spaces.</div>
          ) : (
            <div className="content-fade-in grid gap-4 lg:grid-cols-2">
              {rooms.map((room) => (
                <article key={room.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                  {room.imageUrl && <PropertyPlaceholder imageUrl={room.imageUrl} alt={`${room.roomName} room`} className="mb-4 h-48 w-full" />}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-slate-900">{room.roomName}</h3>
                        {isNewRoom(room) && <StatusPill tone="blue">New</StatusPill>}
                      </div>
                      <p className="mt-1 text-sm text-slate-500">{roomTypeLabel(room.roomType)} · {formatPrice(room.monthlyPrice)} per month</p>
                    </div>
                    <StatusPill tone={roomStatusTone(room.availabilityStatus)}>{roomStatusLabel(room.availabilityStatus)}</StatusPill>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div><p className="text-xs text-slate-500">Advance</p><p className="mt-1 font-semibold">{formatPrice(room.advancePayment)}</p></div>
                    <div><p className="text-xs text-slate-500">Capacity</p><p className="mt-1 font-semibold">{room.maximumOccupants}</p></div>
                    <div><p className="text-xs text-slate-500">Occupants</p><p className="mt-1 font-semibold">{room.currentOccupants}</p></div>
                    <div><p className="text-xs text-slate-500">Spaces left</p><p className="mt-1 font-semibold text-emerald-700">{room.availableSpaces}</p></div>
                  </div>
                  <p className="mt-4 text-sm capitalize text-slate-600">{room.genderPolicy} · {room.sharingArrangement.replace('_', ' ')} · {room.facilities.map((facility) => facility.replaceAll('_', ' ')).join(', ') || 'No facilities listed'}</p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <span className="text-xs text-slate-500">Last updated: {formatRoomTimestamp(room)}</span>
                    {!ownerPreview && <Link to={`/student/properties/${propertyId}/book/${room.id}`} className={secondaryButtonClass}>Request booking</Link>}
                    {ownerPreview && <Link to="/owner/rooms" className={secondaryButtonClass}>Manage rooms</Link>}
                  </div>
                </article>
              ))}
            </div>
          )}
          </section>
        </div>
      </div>
    </ContentFadeIn>
  )
}
