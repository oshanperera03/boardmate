import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, BadgeCheck, CheckCircle2, MapPin, Menu, MessageCircle, Search, ShieldCheck, X } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ScrollReveal } from '../../components/animations/ScrollReveal'
import { useAuth } from '../../contexts/AuthContext'
import { login, loginAsAdmin, logout, register, requestPasswordReset } from '../../services/auth/authService'
import { getPublicPlatformStats } from '../../services/discovery/discoveryService'
import { getSupabaseClient } from '../../services/supabase/config'
import { campusOptions } from '../../constants/campuses'
import { getAppErrorMessage, emailPattern, sriLankanPhonePattern, strongPasswordPattern } from '../../utils/validation'
import { Alert, Brand, Field, primaryButtonClass, secondaryButtonClass, SkeletonBlock, WorkspaceShellSkeleton } from '../../components/common/UI'
import { AuthCard } from '../../components/auth/AuthCard'

function AnimatedCount({ value, loading }: { value: number | null; loading: boolean }) {
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (value === null) return

    let frame = 0
    let startTime: number | null = null
    const duration = 2200
    const updateCount = (timestamp: number) => {
      if (startTime === null) startTime = timestamp
      const progress = Math.min((timestamp - startTime) / duration, 1)
      setCount(Math.round(value * (1 - Math.pow(1 - progress, 3))))
      if (progress < 1) frame = window.requestAnimationFrame(updateCount)
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      frame = window.requestAnimationFrame(() => setCount(value))
    } else {
      frame = window.requestAnimationFrame(updateCount)
    }

    return () => window.cancelAnimationFrame(frame)
  }, [value])

  const displayedCount = count < 10
    ? count.toLocaleString('en-LK')
    : `${(Math.floor(count / 10) * 10).toLocaleString('en-LK')}+`

  if (loading) return <><span role="status" className="sr-only">Loading community total</span><SkeletonBlock as="span" className="h-7 w-14 rounded-lg align-middle sm:h-9" /></>
  return value === null ? <>—</> : <>{displayedCount}</>
}

export function LandingPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [platformStats, setPlatformStats] = useState<{ registeredStudents: number; approvedBoardings: number; studentsHoused: number } | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState('')

  useEffect(() => {
    let isMounted = true
    void getPublicPlatformStats()
      .then((stats) => {
        if (isMounted) setPlatformStats(stats)
      })
      .catch((issue: unknown) => {
        if (isMounted) setStatsError(getAppErrorMessage(issue))
      })
      .finally(() => {
        if (isMounted) setStatsLoading(false)
      })
    return () => { isMounted = false }
  }, [])

  return (
    <div className="home-page min-h-screen overflow-hidden bg-[#faf8f4] text-[#242323]">
      <header className="sticky top-0 z-40 border-b border-[#eee8df]/80 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-[1600px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Brand />
          <nav className="hidden items-center gap-8 md:flex" aria-label="Main navigation">
            <Link to="/boardings" className="text-sm font-medium text-[#5b5650] transition hover:text-[#bd5b39]">Browse boardings</Link>
            <a href="#how-it-works" className="text-sm font-medium text-[#5b5650] transition hover:text-[#bd5b39]">How it works</a>
            <Link to="/owner/register" className="text-sm font-medium text-[#5b5650] transition hover:text-[#bd5b39]">List your boarding</Link>
            <Link to="/login" className="text-sm font-semibold text-[#393431] transition hover:text-[#bd5b39]">Sign in</Link>
            <Link to="/register" className={`${primaryButtonClass} px-5`}>Join BoardMate <ArrowRight size={16} /></Link>
          </nav>
          <button type="button" className="grid size-11 place-items-center rounded-full border border-[#eee8df] bg-white text-[#393431] md:hidden" onClick={() => setMobileMenuOpen((open) => !open)} aria-expanded={mobileMenuOpen} aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}>
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        {mobileMenuOpen && <nav className="grid gap-1 border-t border-[#eee8df] bg-white px-5 py-4 md:hidden" aria-label="Mobile navigation">
          <Link onClick={() => setMobileMenuOpen(false)} to="/boardings" className="rounded-xl px-3 py-3 text-sm font-semibold text-[#393431]">Browse boardings</Link>
          <a onClick={() => setMobileMenuOpen(false)} href="#how-it-works" className="rounded-xl px-3 py-3 text-sm font-semibold text-[#393431]">How it works</a>
          <Link onClick={() => setMobileMenuOpen(false)} to="/about" className="rounded-xl px-3 py-3 text-sm font-semibold text-[#393431]">About</Link>
          <Link onClick={() => setMobileMenuOpen(false)} to="/contact" className="rounded-xl px-3 py-3 text-sm font-semibold text-[#393431]">Contact</Link>
          <Link onClick={() => setMobileMenuOpen(false)} to="/owner/register" className="rounded-xl px-3 py-3 text-sm font-semibold text-[#393431]">List your boarding</Link>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Link onClick={() => setMobileMenuOpen(false)} to="/login" className={`${secondaryButtonClass} rounded-full`}>Sign in</Link>
            <Link onClick={() => setMobileMenuOpen(false)} to="/register" className={`${primaryButtonClass} rounded-full`}>Join BoardMate</Link>
          </div>
        </nav>}
      </header>
      <main>
        <section className="w-full bg-[#faf8f4]">
          <div className="mx-auto grid min-h-[calc(100svh-76px)] max-w-[1600px] items-center gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12 lg:px-12">
            <div className="py-6 lg:py-12">
              <span className="hero-copy-in hero-copy-delay-1 inline-flex w-fit items-center gap-2 rounded-full bg-[#fff0e6] px-4 py-2 text-[11px] font-bold tracking-[0.12em] text-[#a95636]"><BadgeCheck size={14} /> TRUSTED STUDENT ACCOMMODATION</span>
              <h1 className="hero-copy-in hero-copy-delay-2 mt-6 max-w-2xl font-serif text-[clamp(3rem,6.2vw,5.5rem)] font-medium leading-[0.98] tracking-[-0.045em] text-[#242323]">Find the place where you <span className="text-[#c85d3b]">belong.</span></h1>
              <p className="hero-copy-in hero-copy-delay-3 mt-5 max-w-xl text-base leading-7 text-[#6c6259] sm:text-lg sm:leading-8">Discover comfortable student boardings and shared housing near your campus. Compare the details and take your next step with confidence.</p>
              <div className="hero-copy-in hero-copy-delay-3 mt-7 flex flex-wrap gap-3">
                <Link to="/boardings" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#c85d3b] px-6 text-sm font-bold text-white shadow-md shadow-[#c85d3b]/15 transition hover:-translate-y-0.5 hover:bg-[#a9472a]">Explore boardings <ArrowRight size={17} /></Link>
                <a href="#how-it-works" className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#ddd2c6] bg-white px-6 text-sm font-semibold text-[#393431] transition hover:border-[#c85d3b]/50 hover:bg-[#fff8f1]">How it works</a>
              </div>
              <div className="hero-copy-in hero-copy-delay-3 mt-8 grid max-w-lg grid-cols-3 gap-3 border-t border-[#e8dfd3] pt-5 sm:gap-5">
                <div><p className="font-serif text-2xl font-semibold text-[#242323] sm:text-3xl"><AnimatedCount value={platformStats?.registeredStudents ?? null} loading={statsLoading} /></p><p className="mt-1 text-[11px] font-medium leading-4 text-[#77736e] sm:text-xs">Registered students</p></div>
                <div className="border-l border-[#e8dfd3] pl-3 sm:pl-5"><p className="font-serif text-2xl font-semibold text-[#242323] sm:text-3xl"><AnimatedCount value={platformStats?.approvedBoardings ?? null} loading={statsLoading} /></p><p className="mt-1 text-[11px] font-medium leading-4 text-[#77736e] sm:text-xs">Approved boardings</p></div>
                <div className="border-l border-[#e8dfd3] pl-3 sm:pl-5"><p className="font-serif text-2xl font-semibold text-[#242323] sm:text-3xl"><AnimatedCount value={platformStats?.studentsHoused ?? null} loading={statsLoading} /></p><p className="mt-1 text-[11px] font-medium leading-4 text-[#77736e] sm:text-xs">Students housed</p></div>
              </div>
              {statsError && <p role="alert" className="mt-3 max-w-md text-xs leading-5 text-[#a95636]">Live community totals could not be loaded: {statsError}</p>}
              <div className="hero-copy-in hero-copy-delay-3 mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#6c6259]"><span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-[#b96343]" /> Owner accounts reviewed</span><span className="inline-flex items-center gap-2"><MapPin size={15} className="text-[#b96343]" /> Search near your campus</span></div>
            </div>
            <div className="relative min-h-[420px] overflow-hidden rounded-[26px] bg-[#e8dfd3] shadow-[0_24px_70px_rgba(62,48,37,0.12)] sm:min-h-[500px] lg:min-h-[620px]">
              <img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1800&q=85" alt="Warm, welcoming student living space" fetchPriority="high" className="hero-photo absolute inset-0 size-full object-cover object-center" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#211a16]/35 via-transparent to-transparent" />
              <div className="hero-copy-in hero-copy-delay-3 absolute bottom-4 left-4 right-4 grid gap-3 sm:bottom-6 sm:left-6 sm:right-6 sm:grid-cols-2">
                <div className="rounded-2xl border border-white/70 bg-white/90 p-4 shadow-lg backdrop-blur">
                  <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[#a95636]"><MapPin size={14} /> Find a place near your campus</p>
                  <p className="mt-2 font-serif text-lg leading-snug text-[#242323]">Closer to campus. Closer to feeling at home.</p>
                </div>
                <div className="hidden items-center gap-3 rounded-2xl border border-white/70 bg-white/90 p-4 shadow-lg backdrop-blur sm:flex">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#fff0e6] text-[#bd5b39]"><BadgeCheck size={19} /></span>
                  <div><p className="text-sm font-semibold text-[#242323]">Reviewed owner accounts</p><p className="mt-1 text-xs text-[#77736e]">Listings are reviewed before going live.</p></div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <ScrollReveal replay className="relative flex min-h-screen items-center overflow-hidden px-5 py-12 sm:px-8 sm:py-20">
          <img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2200&q=80" alt="" loading="lazy" className="cinematic-image absolute inset-0 size-full object-cover opacity-30" />
          <div className="absolute inset-0 bg-[#faf8f4]/85" />
          <div className="relative mx-auto w-full max-w-[1600px]">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-end">
            <div><p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">The search, made simpler</p><h2 className="reveal-text reveal-text-delay-1 mt-4 max-w-xl font-serif text-4xl leading-tight tracking-tight text-[#242323] sm:text-5xl">More than a room. A better start.</h2></div>
            <p className="reveal-text reveal-text-delay-2 max-w-2xl text-base leading-7 text-[#77736e] sm:text-lg sm:leading-8">BoardMate brings the details that help students choose together—from nearby campuses and monthly prices to room facilities and genuine student reviews.</p>
          </div>
          <div id="explore" className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: MapPin, title: 'Stay close to campus', text: 'Explore real boardings by campus and nearby area, with distances shown when location data is available.' },
              { icon: Search, title: 'Compare what matters', text: 'Review monthly prices, room types, available spaces, facilities and property details.' },
              { icon: MessageCircle, title: 'Hear from students', text: 'Read reviews shared by students after a completed stay.' },
              { icon: CheckCircle2, title: 'Keep your next steps clear', text: 'Arrange a visit and follow your booking request through your BoardMate account.' },
            ].map(({ icon: Icon, title, text }, index) => (
              <article key={title} className={`reveal-text reveal-text-delay-${index % 3 + 1} group rounded-[20px] border border-[#eee4d8] bg-white p-6 transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(62,48,37,0.09)] sm:p-7`}>
                <span className={`grid size-12 place-items-center rounded-2xl ${index % 2 ? 'bg-[#f5ede4] text-[#7d5b44]' : 'bg-[#fff0e6] text-[#bd5b39]'}`}><Icon size={22} /></span>
                <h3 className={`reveal-text reveal-text-delay-${index % 3 + 1} mt-5 font-serif text-xl text-[#202321]`}>{title}</h3>
                <p className={`reveal-text reveal-text-delay-${index % 3 + 1} mt-2 text-sm leading-6 text-[#77736e]`}>{text}</p>
              </article>
            ))}
          </div>
          </div>
        </ScrollReveal>
        <ScrollReveal replay id="how-it-works" className="relative flex min-h-screen items-center overflow-hidden bg-[#f4eee6] px-5 py-16 sm:px-8 sm:py-24">
          <img src="https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=2200&q=80" alt="" loading="lazy" className="cinematic-image absolute inset-0 size-full object-cover opacity-20" />
          <div className="absolute inset-0 bg-[#f4eee6]/85" />
          <div className="relative mx-auto w-full max-w-[1600px]">
            <div className="mx-auto max-w-2xl text-center"><p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">A clear path to your next place</p><h2 className="reveal-text reveal-text-delay-1 mt-4 font-serif text-4xl leading-tight tracking-tight sm:text-5xl">Find it. Visit. Decide.</h2><p className="reveal-text reveal-text-delay-2 mt-4 leading-7 text-[#77736e]">Take the next step when you’re ready. Your account keeps your requests and updates together.</p></div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {[
                { number: '01', title: 'Discover', description: 'Search available rooms and compare locations, monthly prices and facilities.' },
                { number: '02', title: 'Arrange a visit', description: 'Choose a preferred visit date and follow the owner’s response in your account.' },
                { number: '03', title: 'Make your decision', description: 'Review the room in person, then continue through the existing BoardMate booking process.' },
              ].map((step, index) => (
                <article key={step.number} className={`reveal-text reveal-text-delay-${index + 1} relative rounded-[20px] border border-[#eee4d8] bg-white p-7 sm:p-8`}>
                  <p className="reveal-text font-serif text-5xl text-[#c85d3b]">{step.number}</p><h3 className="reveal-text reveal-text-delay-1 mt-5 font-serif text-2xl">{step.title}</h3><p className="reveal-text reveal-text-delay-2 mt-2 text-sm leading-6 text-[#77736e]">{step.description}</p>
                  {index < 2 && <div className="absolute right-7 top-10 hidden h-px w-8 bg-[#eadfd3] md:block" />}
                </article>
              ))}
            </div>
          </div>
        </ScrollReveal>
        <ScrollReveal replay className="relative flex min-h-screen items-center overflow-hidden px-5 py-16 sm:px-8 sm:py-24">
          <img src="https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=2200&q=80" alt="" loading="lazy" className="cinematic-image absolute inset-0 size-full object-cover opacity-20" />
          <div className="absolute inset-0 bg-[#faf8f4]/90" />
          <div className="relative mx-auto grid w-full max-w-[1600px] gap-10 lg:grid-cols-2 lg:items-center">
          <div className="reveal-text relative min-h-[380px] overflow-hidden rounded-[30px] bg-[#d6e5df] sm:min-h-[470px]">
            <img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80" alt="A bright, welcoming shared living room" loading="lazy" className="cinematic-image absolute inset-0 size-full object-cover" />
            <div className="absolute inset-x-4 bottom-4 rounded-2xl bg-white/90 p-4 backdrop-blur sm:inset-x-6 sm:bottom-6"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#ad5a39]"><CheckCircle2 size={14} /> Your student home, your way</p><p className="mt-1 font-serif text-xl">Comfort, community and campus—closer together.</p></div>
          </div>
          <div className="lg:pl-8">
            <p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">Made with students in mind</p>
            <h2 className="reveal-text reveal-text-delay-1 mt-4 max-w-xl font-serif text-4xl leading-tight tracking-tight sm:text-5xl">Choose with clarity. Settle in with confidence.</h2>
            <p className="reveal-text reveal-text-delay-2 mt-5 max-w-xl leading-7 text-[#77736e]">A new place is a big decision. BoardMate helps you explore available spaces around campus and keep track of the process—from finding a room to requesting a visit and managing your booking.</p>
            <ul className="mt-7 grid gap-4 text-sm text-[#4c514d]">
              <li className="flex gap-3"><BadgeCheck size={19} className="shrink-0 text-[#bd5b39]" /> Compare live availability, prices and room details</li>
              <li className="flex gap-3"><BadgeCheck size={19} className="shrink-0 text-[#bd5b39]" /> Keep visit and booking updates in one place</li>
              <li className="flex gap-3"><BadgeCheck size={19} className="shrink-0 text-[#bd5b39]" /> See reviews from students who completed a stay</li>
            </ul>
            <Link to="/boardings" className="mt-8 inline-flex items-center gap-2 text-sm font-bold text-[#a95636] hover:text-[#793b25]">Explore available boardings <ArrowRight size={17} /></Link>
          </div>
          </div>
        </ScrollReveal>
        <ScrollReveal replay className="relative flex min-h-screen items-center overflow-hidden bg-[#f7f1e8] px-5 py-16 text-[#242323] sm:px-8 sm:py-24">
          <img src="https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=2200&q=80" alt="" loading="lazy" className="cinematic-image absolute inset-y-0 right-0 h-full w-full object-cover opacity-15 sm:opacity-30 lg:w-[58%] lg:opacity-80" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#f7f1e8] via-[#f7f1e8]/90 to-[#f7f1e8]/40 lg:via-[#f7f1e8]/85 lg:to-transparent" />
          <div className="relative mx-auto grid min-h-[75svh] w-full max-w-[1600px] items-center overflow-hidden md:grid-cols-[1.1fr_0.9fr]">
            <div className="reveal-text p-7 sm:p-12 lg:p-14"><p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">For boarding owners</p><h2 className="reveal-text reveal-text-delay-1 mt-4 max-w-xl font-serif text-4xl leading-tight sm:text-5xl">Have a space for students?</h2><p className="reveal-text reveal-text-delay-2 mt-5 max-w-lg leading-7 text-[#6c6259]">Connect your boarding with students searching around campus. Submit your details and listing for administrator review before they go live.</p><Link to="/owner/register" className="reveal-text reveal-text-delay-3 mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#c85d3b] px-6 text-sm font-bold text-white transition hover:bg-[#a9472a]">List your boarding <ArrowRight size={17} /></Link></div>
            <div className="reveal-text relative hidden min-h-[260px] md:block"><img src="https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=80" alt="Thoughtfully arranged shared accommodation" loading="lazy" className="cinematic-image absolute inset-0 size-full rounded-[24px] object-cover opacity-90" /><div className="absolute inset-0 rounded-[24px] bg-gradient-to-r from-[#f7f1e8]/20 to-transparent" /></div>
          </div>
        </ScrollReveal>
        <ScrollReveal replay className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-16 sm:px-8 sm:py-24">
          <img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2200&q=80" alt="" loading="lazy" className="cinematic-image absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-[#3d2c20]/40" />
          <div className="reveal-text relative mx-auto w-full max-w-[1200px] rounded-[24px] border border-white/75 bg-white/95 px-6 py-12 text-center shadow-2xl backdrop-blur-sm sm:px-12 sm:py-16">
            <p className="reveal-text text-xs font-bold uppercase tracking-[0.2em] text-[#ad5a39]">Start where you are</p><h2 className="reveal-text reveal-text-delay-1 mx-auto mt-4 max-w-2xl font-serif text-4xl leading-tight tracking-tight sm:text-5xl">Your next chapter is closer than you think.</h2>            <p className="reveal-text reveal-text-delay-2 mx-auto mt-4 max-w-xl leading-7 text-[#77736e]">Discover comfortable student accommodation near your university or campus.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3"><Link to="/register" className={`${primaryButtonClass} px-6`}>Create student account <ArrowRight size={16} /></Link><Link to="/owner/register" className={`${secondaryButtonClass} px-6`}>I have a boarding</Link></div>
          </div>
        </ScrollReveal>
      </main>
      <footer className="border-t border-[#eee8df] bg-[#f5f0e9] px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-[1600px] flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div><Brand /><p className="mt-2 text-xs text-[#77736e]">A better way to find your place near campus.</p></div>
          <nav className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-[#5b5650]" aria-label="Footer navigation">
            <Link to="/boardings" className="hover:text-[#a95636]">Browse boardings</Link>
            <a href="#how-it-works" className="hover:text-[#a95636]">How it works</a>
            <Link to="/owner/register" className="hover:text-[#a95636]">List your boarding</Link>
            <Link to="/about" className="hover:text-[#a95636]">About</Link>
            <Link to="/contact" className="hover:text-[#a95636]">Contact</Link>
            <Link to="/privacy" className="hover:text-[#a95636]">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-[#a95636]">Terms of Service</Link>
            <Link to="/login" className="hover:text-[#a95636]">Sign in</Link>
          </nav>
          <p className="text-xs text-[#77736e]">© BoardMate</p>
        </div>
      </footer>
    </div>
  )
}

interface OwnerOnboardingProperty {
  propertyName: string
  city: string
  address: string
  genderPolicy: 'boys' | 'girls' | 'mixed'
  nearbyCampuses: string[]
  description: string
}

function emptyOnboardingProperty(): OwnerOnboardingProperty {
  return {
    propertyName: '',
    city: '',
    address: '',
    genderPolicy: 'mixed',
    nearbyCampuses: campusOptions[0] ? [campusOptions[0].value] : [],
    description: '',
  }
}

export function RegistrationPage({ owner = false }: { owner?: boolean }) {
  const navigate = useNavigate()
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [fullName, setFullName] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [ownerAddress, setOwnerAddress] = useState('')
  const [nicNumber, setNicNumber] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [propertyCount, setPropertyCount] = useState(1)
  const [properties, setProperties] = useState<OwnerOnboardingProperty[]>([emptyOnboardingProperty()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function handlePropertyCountChange(nextCount: number) {
    const safeCount = Math.max(1, Math.min(5, nextCount))
    setPropertyCount(safeCount)
    setProperties((current) => {
      if (safeCount > current.length) {
        return [...current, ...Array.from({ length: safeCount - current.length }, () => emptyOnboardingProperty())]
      }
      return current.slice(0, safeCount)
    })
  }

  function updateProperty(index: number, patch: Partial<OwnerOnboardingProperty>) {
    setProperties((current) => current.map((item, idx) => idx === index ? { ...item, ...patch } : item))
    setError('')
  }

  function validatePersonalDetails(): boolean {
    const cleanedPhone = phoneNumber.replace(/[\s()-]/g, '')
    const requiredErrors: Record<string, string> = {}
    if (!fullName.trim()) requiredErrors.fullName = 'Enter your full name.'
    if (!cleanedPhone) requiredErrors.phoneNumber = 'Enter your WhatsApp / mobile number.'
    if (owner && !ownerAddress.trim()) requiredErrors.ownerAddress = 'Enter your address.'
    if (owner && !nicNumber.trim()) requiredErrors.nicNumber = 'Enter your NIC number.'
    if (Object.keys(requiredErrors).length) {
      setFieldErrors(requiredErrors)
      return false
    }
    if (!sriLankanPhonePattern.test(cleanedPhone)) {
      setFieldErrors({ phoneNumber: 'Enter a valid Sri Lankan mobile number, such as 0712345678 or +94712345678.' })
      return false
    }
    return true
  }

  function validatePropertyDetails(): boolean {
    const invalidIndex = properties.findIndex((p) => !p.propertyName.trim() || !p.city.trim() || !p.address.trim())
    if (invalidIndex !== -1) {
      setError(`Complete the property name, city, and address for Property ${invalidIndex + 1}.`)
      return false
    }
    return true
  }

  function validateLoginDetails(): boolean {
    const requiredErrors: Record<string, string> = {}
    if (!email.trim()) requiredErrors.email = 'Enter your email address.'
    if (!password) requiredErrors.password = 'Enter a password.'
    if (!confirmation) requiredErrors.confirmation = 'Confirm your password.'
    if (Object.keys(requiredErrors).length) {
      setFieldErrors(requiredErrors)
      return false
    }
    if (!emailPattern.test(email.trim())) {
      setFieldErrors({ email: 'Enter a valid email address.' })
      return false
    }
    if (!strongPasswordPattern.test(password)) {
      setFieldErrors({ password: 'Use at least 8 characters with uppercase and lowercase letters, a number, and a symbol.' })
      return false
    }
    if (password !== confirmation) {
      setFieldErrors({ confirmation: 'Your passwords do not match.' })
      return false
    }
    return true
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setFieldErrors({})

    if (owner) {
      if (step === 1) {
        if (validatePersonalDetails()) setStep(2)
        return
      }
      if (step === 2) {
        if (validatePropertyDetails()) setStep(3)
        return
      }
      if (!validateLoginDetails()) return
    } else {
      if (!validatePersonalDetails() || !validateLoginDetails()) return
    }

    setBusy(true)
    try {
      const cleanedPhone = phoneNumber.replace(/[\s()-]/g, '')
      const hasSession = await register({ fullName: fullName.trim(), email: email.trim(), phoneNumber: cleanedPhone, password, role: owner ? 'owner' : 'student' })

      if (owner && hasSession) {
        const client = await getSupabaseClient()
        const { data: { user } } = await client.auth.getUser()
        if (user) {
          for (const property of properties) {
            await client.from('properties').insert({
              owner_id: user.id,
              property_name: property.propertyName.trim(),
              description: property.description.trim(),
              property_type: 'boarding',
              gender_policy: property.genderPolicy,
              facilities: [],
              images: [],
              location: {
                address: property.address.trim(),
                city: property.city.trim(),
                nearbyCampuses: property.nearbyCampuses.map((name) => ({ name, distance: '' })),
              },
              approval_status: 'approved',
            })
          }
        }
      } else if (owner && !hasSession) {
        try {
          localStorage.setItem(
            `boardmate:pending-owner-properties:${email.trim().toLowerCase()}`,
            JSON.stringify(properties),
          )
        } catch {
          // Ignore storage quota errors
        }
      }

      if (hasSession) navigate('/', { replace: true })
      else setMessage('Check your email to confirm your account, then sign in.')
    } catch (issue) {
      const code = typeof issue === 'object' && issue && 'code' in issue ? String(issue.code) : ''
      const field = code === 'user_already_exists' || code === 'email_exists' || code === 'email_address_invalid'
        ? 'email'
        : code === 'weak_password'
          ? 'password'
          : ''
      if (field) setFieldErrors({ [field]: getAppErrorMessage(issue) })
      else setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  const ownerStepTitles: Record<1 | 2 | 3, { title: string; description: string }> = {
    1: { title: 'Register as a boarding owner', description: 'Enter your personal details to get started.' },
    2: { title: 'Your property details', description: 'Tell us about your boarding properties.' },
    3: { title: 'Create your login', description: 'Set up your email and password to finish.' },
  }

  return (
    <AuthCard
      title={owner ? ownerStepTitles[step].title : 'Create your student account'}
      description={owner ? ownerStepTitles[step].description : 'Create a free account and start building your student profile.'}
    >
      {owner && (
        <div className="mb-6 flex items-center" aria-label="Registration steps">
          {[1, 2, 3].map((num, idx) => {
            const active = step >= num
            return (
              <div key={num} className={`flex items-center ${idx < 2 ? 'flex-1' : ''}`}>
                <div className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold transition ${active ? 'bg-[#c85d3b] text-white' : 'border border-[#d8cfc3] bg-white text-slate-400'}`}>
                  {num}
                </div>
                {idx < 2 && (
                  <div className={`mx-2 h-0.5 flex-1 transition ${step > num ? 'bg-[#c85d3b]' : 'bg-[#e8e1d8]'}`} />
                )}
              </div>
            )
          })}
        </div>
      )}

      <form className="grid gap-4" onSubmit={submit} noValidate>
        {error && <Alert>{error}</Alert>}
        {message && <Alert type="success">{message}</Alert>}

        {!owner ? (
          <>
            <Field name="fullName" label="Full name" autoComplete="name" value={fullName} onChange={(event) => { setFullName(event.target.value); setFieldErrors((current) => ({ ...current, fullName: '' })) }} required maxLength={100} error={fieldErrors.fullName} />
            <Field name="email" label="Email address" type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setFieldErrors((current) => ({ ...current, email: '' })) }} required error={fieldErrors.email} />
            <Field name="phoneNumber" label="Sri Lankan mobile number" type="tel" autoComplete="tel" placeholder="071 234 5678" value={phoneNumber} onChange={(event) => { setPhoneNumber(event.target.value); setFieldErrors((current) => ({ ...current, phoneNumber: '' })) }} required error={fieldErrors.phoneNumber} />
            <Field name="password" label="Password" type="password" autoComplete="new-password" value={password} onChange={(event) => { setPassword(event.target.value); setFieldErrors((current) => ({ ...current, password: '' })) }} required hint="At least 8 characters, including upper- and lowercase letters, a number, and a symbol." error={fieldErrors.password} />
            <Field name="confirmation" label="Confirm password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => { setConfirmation(event.target.value); setFieldErrors((current) => ({ ...current, confirmation: '' })) }} required error={fieldErrors.confirmation} />
            <button className={`${primaryButtonClass} mt-1 w-full`} disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          </>
        ) : step === 1 ? (
          <>
            <Field name="fullName" label="Full name" autoComplete="name" value={fullName} onChange={(event) => { setFullName(event.target.value); setFieldErrors((current) => ({ ...current, fullName: '' })) }} required maxLength={100} error={fieldErrors.fullName} />
            <Field name="phoneNumber" label="WhatsApp / mobile number" type="tel" autoComplete="tel" placeholder="071 234 5678" value={phoneNumber} onChange={(event) => { setPhoneNumber(event.target.value); setFieldErrors((current) => ({ ...current, phoneNumber: '' })) }} required error={fieldErrors.phoneNumber} />
            <Field name="ownerAddress" label="Address" autoComplete="street-address" value={ownerAddress} onChange={(event) => { setOwnerAddress(event.target.value); setFieldErrors((current) => ({ ...current, ownerAddress: '' })) }} required maxLength={200} error={fieldErrors.ownerAddress} />
            <Field name="nicNumber" label="NIC number" value={nicNumber} onChange={(event) => { setNicNumber(event.target.value); setFieldErrors((current) => ({ ...current, nicNumber: '' })) }} required maxLength={20} error={fieldErrors.nicNumber} />
            <button className={`${primaryButtonClass} mt-1 w-full`}>Next: Property details →</button>
          </>
        ) : step === 2 ? (
          <>
            <div className="grid gap-1.5">
              <label htmlFor="owner-property-count" className="text-sm font-semibold text-slate-700">How many properties do you have?</label>
              <select
                id="owner-property-count"
                value={propertyCount}
                onChange={(event) => handlePropertyCountChange(Number(event.target.value))}
                className="h-11 rounded-lg border border-[#e8e1d8] bg-white px-3 text-sm outline-none focus:border-[#d36a45]"
              >
                {[1, 2, 3, 4, 5].map((count) => <option key={count} value={count}>{count} {count === 1 ? 'property' : 'properties'}</option>)}
              </select>
            </div>
            {properties.map((property, index) => (
              <div key={index} className="grid gap-3 rounded-xl border border-[#e8e1d8] bg-[#faf8f4] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#a95636]">Property {index + 1}</p>
                <Field label="Property name" value={property.propertyName} onChange={(event) => updateProperty(index, { propertyName: event.target.value })} required maxLength={120} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="City" value={property.city} onChange={(event) => updateProperty(index, { city: event.target.value })} required maxLength={80} />
                  <div className="grid gap-1.5">
                    <label className="text-sm font-semibold text-slate-700">Gender policy</label>
                    <select value={property.genderPolicy} onChange={(event) => updateProperty(index, { genderPolicy: event.target.value as OwnerOnboardingProperty['genderPolicy'] })} className="h-11 rounded-lg border border-[#e8e1d8] bg-white px-3 text-sm">
                      <option value="boys">Boys</option>
                      <option value="girls">Girls</option>
                      <option value="mixed">Mixed</option>
                    </select>
                  </div>
                </div>
                <Field label="Address" value={property.address} onChange={(event) => updateProperty(index, { address: event.target.value })} required maxLength={200} />
                <div className="grid gap-1.5">
                  <label className="text-sm font-semibold text-slate-700">Nearby campuses (select all that apply)</label>
                  <div className="grid gap-2 rounded-lg border border-[#e8e1d8] bg-white p-3 sm:grid-cols-2">
                    {campusOptions.map((campus) => {
                      const checked = property.nearbyCampuses.includes(campus.value)
                      return (
                        <label key={campus.value} className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? property.nearbyCampuses.filter((item) => item !== campus.value)
                                : [...property.nearbyCampuses, campus.value]
                              updateProperty(index, { nearbyCampuses: next })
                            }}
                            className="size-4 accent-[#c85d3b]"
                          />
                          <span>{campus.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
                <label className="grid gap-1.5 text-sm font-semibold text-slate-700">
                  Short description
                  <textarea value={property.description} onChange={(event) => updateProperty(index, { description: event.target.value })} rows={2} maxLength={500} placeholder="Brief overview of your boarding..." className="rounded-lg border border-[#e8e1d8] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-[#d36a45]" />
                </label>
              </div>
            ))}
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(1)} className={`${secondaryButtonClass} flex-1`}>← Back</button>
              <button className={`${primaryButtonClass} flex-1`}>Next: Login details →</button>
            </div>
          </>
        ) : (
          <>
            <Field name="email" label="Email address" type="email" autoComplete="email" value={email} onChange={(event) => { setEmail(event.target.value); setFieldErrors((current) => ({ ...current, email: '' })) }} required error={fieldErrors.email} />
            <Field name="password" label="Password" type="password" autoComplete="new-password" value={password} onChange={(event) => { setPassword(event.target.value); setFieldErrors((current) => ({ ...current, password: '' })) }} required hint="At least 8 characters, including upper- and lowercase letters, a number, and a symbol." error={fieldErrors.password} />
            <Field name="confirmation" label="Confirm password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => { setConfirmation(event.target.value); setFieldErrors((current) => ({ ...current, confirmation: '' })) }} required error={fieldErrors.confirmation} />
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(2)} className={`${secondaryButtonClass} flex-1`}>← Back</button>
              <button className={`${primaryButtonClass} flex-1`} disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
            </div>
          </>
        )}
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">Already have an account? <Link to={owner ? '/owner/login' : '/login'} className="font-semibold text-[#a95636] hover:underline">Sign in</Link></p>
      {!owner && <p className="mt-3 text-center text-sm text-slate-500">Are you a boarding owner? <Link to="/owner/register" className="font-semibold text-[#a95636] hover:underline">Register here</Link></p>}
    </AuthCard>
  )
}

export function LoginPage({ admin = false, owner = false }: { admin?: boolean; owner?: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { authUser, profile, loading, profileError } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [logoutError, setLogoutError] = useState('')
  if (loading && authUser) return <WorkspaceShellSkeleton />
  if (authUser && profileError) {
    return (
      <AuthCard title="We couldn’t verify your account" description="Your sign-in is active, but the account profile could not be loaded.">
        <Alert>{profileError}</Alert>
        {logoutError && <div className="mt-3"><Alert>{logoutError}</Alert></div>}
        <button className={`${secondaryButtonClass} mt-4 w-full`} onClick={async () => { try { await logout(); navigate('/') } catch (issue) { setLogoutError(getAppErrorMessage(issue)) } }}>Sign out</button>
      </AuthCard>
    )
  }
  if (authUser && !profile) return <WorkspaceShellSkeleton />
  if (authUser && profile) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : profile.role === 'owner' ? (profile.accountStatus === 'suspended' || profile.approvalStatus === 'rejected' ? '/owner/settings' : '/owner') : profile.accountStatus === 'suspended' ? '/account-suspended' : '/student'} replace />
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const email = String(data.get('email') || '').trim()
    const password = String(data.get('password') || '')
    setError('')
    setEmailError('')
    setPasswordError('')
    if (!emailPattern.test(email)) return setEmailError('Enter a valid email address.')
    if (!password) return setPasswordError('Enter your password.')
    setBusy(true)
    try {
      if (admin) await loginAsAdmin(email, password)
      else await login(email, password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(admin ? '/admin' : from || '/', { replace: true })
    } catch (issue) {
      const code = typeof issue === 'object' && issue && 'code' in issue ? String(issue.code) : ''
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setPasswordError(getAppErrorMessage(issue))
      } else if (code === 'auth/user-not-found' || code === 'auth/invalid-email') {
        setEmailError(getAppErrorMessage(issue))
      } else {
        setError(getAppErrorMessage(issue))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard admin={admin} title={admin ? 'Administrator sign in' : 'Welcome back'} description={admin ? 'Sign in with an administrator account provisioned by your platform administrator.' : 'Sign in to continue to your Boardmate account.'}>
      <form className="grid gap-4" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        <Field name="email" label="Email address" type="email" autoComplete="email" required error={emailError} onChange={() => setEmailError('')} />
        <Field name="password" label="Password" type="password" autoComplete="current-password" required error={passwordError} onChange={() => setPasswordError('')} />
        {!admin && <div className="text-right"><Link to="/forgot-password" className="text-sm font-semibold text-[#a95636] hover:underline">Forgot password?</Link></div>}
        <button className={`${primaryButtonClass} w-full`} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      {!admin && (
        <div className="mt-5 text-center text-sm text-slate-500">
          {owner ? <>Not registered as an owner? <Link to="/owner/register" className="font-semibold text-[#a95636] hover:underline">Create an owner account</Link></> : <>New to Boardmate? <Link to="/register" className="font-semibold text-[#a95636] hover:underline">Create an account</Link></>}
          <p className="mt-3">{owner ? <Link to="/login" className="font-semibold text-[#a95636] hover:underline">Student sign in</Link> : <Link to="/owner/login" className="font-semibold text-[#a95636] hover:underline">Boarding owner sign in</Link>}</p>
        </div>
      )}
      {admin && <p className="mt-5 text-center text-xs text-slate-500">Administrator accounts cannot be created from this page.</p>}
    </AuthCard>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setError('')
    if (!emailPattern.test(email)) return setError('Enter a valid email address.')
    setBusy(true)
    try {
      await requestPasswordReset(email.trim())
      setMessage('If an account exists for this email, a password reset link is on its way.')
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Reset your password" description="Enter the email address you used to register and we’ll send you a reset link.">
      <form className="grid gap-4" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        {message && <Alert type="success">{message}</Alert>}
        <Field label="Email address" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <button className={`${primaryButtonClass} w-full`} disabled={busy}>{busy ? 'Sending link…' : 'Send reset link'}</button>
      </form>
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-semibold text-[#a95636] hover:underline">Back to sign in</Link></p>
    </AuthCard>
  )
}

