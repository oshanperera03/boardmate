import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, BadgeCheck, Building2, CheckCircle2, GraduationCap, House, MapPin, Search, ShieldCheck, Star } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { login, loginAsAdmin, loginAsAdminWithGoogle, loginWithGoogle, logout, register, registerWithGoogle, requestPasswordReset } from '../../services/auth/authService'
import { getAppErrorMessage, emailPattern, sriLankanPhonePattern, strongPasswordPattern } from '../../utils/validation'
import { Alert, Brand, Field, primaryButtonClass, secondaryButtonClass, Spinner } from '../../components/common/UI'
import { GoogleIcon } from '../../components/auth/GoogleIcon'
import { AuthCard } from '../../components/auth/AuthCard'



function ScrollReveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const sectionRef = useRef<HTMLElement>(null)
  const [isVisible, setIsVisible] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    if (typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true)
        observer.unobserve(section)
      }
    }, { threshold: 0.12 })
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  return (
    <section ref={sectionRef} className={`scroll-reveal ${isVisible ? 'is-visible' : ''} ${className}`}>
      {children}
    </section>
  )
}

export function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-5 sm:px-8">
        <Brand />
        <nav className="flex items-center gap-2 sm:gap-3">
          <Link to="/login" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Sign in</Link>
          <Link to="/register" className={primaryButtonClass}>Join as a student</Link>
        </nav>
      </header>
      <main>
        <ScrollReveal className="relative overflow-hidden bg-[#f4f8fc]">
          <div className="absolute -right-32 -top-32 size-[520px] rounded-full border-[80px] border-white/60" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-1.5 text-xs font-semibold text-[#183b63]">
                <span className="size-1.5 rounded-full bg-emerald-500" /> Made for campus life in Sri Lanka
              </span>
              <h1 className="mt-6 max-w-2xl text-4xl font-bold leading-[1.12] tracking-tight text-slate-950 sm:text-6xl">
                Looking for a place for your <span className="text-[#2b65a0]">university journey?</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
                Find student-friendly rooms around campus, compare prices and facilities, and read reviews from students who have stayed there.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/register" className={primaryButtonClass}>Find your student home <ArrowRight size={17} /></Link>
                <Link to="/owner/register" className={secondaryButtonClass}>List a place to stay</Link>
              </div>
              <div className="mt-8 flex items-center gap-2 text-sm text-slate-500"><ShieldCheck size={17} className="text-emerald-600" /> Owner accounts are reviewed to help build a trusted community.</div>
            </div>
            <div className="hidden lg:block">
              <div className="relative mx-auto max-w-[440px] rounded-[30px] border border-blue-100 bg-white p-6 shadow-[0_30px_90px_rgba(35,78,125,0.12)]">
                <div className="flex items-center justify-between">
                  <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Your next chapter</p><p className="mt-1 text-lg font-bold text-slate-900">A better start near campus</p></div>
                  <span className="grid size-11 place-items-center rounded-2xl bg-blue-50 text-[#2b65a0]"><House size={22} /></span>
                </div>
                <div className="mt-6 rounded-2xl bg-[#eaf2fa] p-5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-full bg-white text-[#2b65a0]"><MapPin size={22} /></span>
                    <div><p className="text-sm font-bold text-slate-800">Search around campus</p><p className="text-xs text-slate-500">Explore locations that fit your plans</p></div>
                    <Search className="ml-auto text-[#2b65a0]" size={19} />
                  </div>
                </div>
                <div className="mt-3 rounded-2xl border border-slate-100 p-5">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-full bg-amber-50 text-amber-700"><Star size={21} /></span>
                    <div><p className="text-sm font-bold text-slate-800">Compare with confidence</p><p className="text-xs text-slate-500">Rooms, facilities, prices and reviews</p></div>
                    <BadgeCheck className="ml-auto text-emerald-600" size={19} />
                  </div>
                </div>
                <p className="mt-5 text-center text-xs text-slate-400">Find a place that feels right for your student life.</p>
              </div>
            </div>
          </div>
        </ScrollReveal>
        <ScrollReveal className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Your university journey, made easier</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Find more than a room. Find your fit.</h2>
            <p className="mt-3 leading-7 text-slate-500">The right place can make settling into campus life feel a little easier. Boardmate helps you explore options and make an informed choice.</p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="grid size-11 place-items-center rounded-xl bg-blue-50 text-[#2b65a0]"><MapPin size={22} /></span>
              <h3 className="mt-4 font-bold text-slate-900">Search near campus</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">Explore properties by campus and distance to find a location that works for your daily routine.</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Search size={22} /></span>
              <h3 className="mt-4 font-bold text-slate-900">Compare room details</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">Check monthly prices, available spaces, facilities and other details before you decide.</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="grid size-11 place-items-center rounded-xl bg-amber-50 text-amber-700"><Star size={22} /></span>
              <h3 className="mt-4 font-bold text-slate-900">Read real experiences</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">See ratings and reviews shared by students who have completed a stay at the property.</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="grid size-11 place-items-center rounded-xl bg-violet-50 text-violet-700"><CheckCircle2 size={22} /></span>
              <h3 className="mt-4 font-bold text-slate-900">Request a booking</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">When a room feels right, send a booking request and follow its status from your account.</p>
            </article>
          </div>
        </ScrollReveal>
        <ScrollReveal className="bg-[#f4f8fc] px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-7xl">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">A simple way to get started</p>
              <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">From searching to settling in</h2>
              <p className="mt-3 leading-7 text-slate-500">Take it one step at a time. Your next chapter starts with finding the place that works for you.</p>
            </div>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {[
                { number: '01', title: 'Create your free account', description: 'Sign up as a student to access property listings and manage your accommodation search.' },
                { number: '02', title: 'Explore and compare', description: 'Browse properties, check room availability and pricing, and read student reviews.' },
                { number: '03', title: 'Send a booking request', description: 'Choose a room and contact the owner through a booking request on Boardmate.' },
              ].map((step) => (
                <article key={step.number} className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7">
                  <p className="text-sm font-bold tracking-widest text-[#2b65a0]">{step.number}</p>
                  <h3 className="mt-3 text-lg font-bold text-slate-900">{step.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-500">{step.description}</p>
                </article>
              ))}
            </div>
          </div>
        </ScrollReveal>
        <ScrollReveal className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">One community, two journeys</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">A better experience for students and owners</h2>
            <p className="mt-3 leading-7 text-slate-500">Whether you are finding your first place near campus or welcoming students into yours, Boardmate brings the process together.</p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
              <GraduationCap className="text-[#2b65a0]" size={26} />
              <h3 className="mt-4 text-xl font-bold text-slate-900">For students starting a new chapter</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">Build your profile, discover available rooms, compare the details that matter and keep track of booking requests in one place.</p>
              <Link to="/register" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#183b63]">Create a student account <ArrowRight size={16} /></Link>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
              <Building2 className="text-amber-700" size={26} />
              <h3 className="mt-4 text-xl font-bold text-slate-900">For owners with a place to share</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">Register your property and rooms, manage booking requests and connect with students looking for a place to stay. Owner accounts are reviewed before access is enabled.</p>
              <Link to="/owner/register" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#183b63]">Register as an owner <ArrowRight size={16} /></Link>
            </article>
          </div>
        </ScrollReveal>
        <ScrollReveal className="px-5 pb-16 sm:px-8 sm:pb-20">
          <div className="mx-auto max-w-7xl rounded-3xl bg-[#183b63] px-6 py-10 text-center text-white sm:px-12 sm:py-14">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-200">Your campus life starts somewhere</p>
            <h2 className="mx-auto mt-3 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">Ready to find a place that feels like yours?</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-blue-100 sm:text-base">Join Boardmate and take the first step towards a more comfortable university journey.</p>
            <Link to="/register" className="mt-7 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-[#183b63] transition hover:bg-blue-50 focus:outline-none focus:ring-4 focus:ring-blue-200">Start your search <ArrowRight size={17} /></Link>
          </div>
        </ScrollReveal>
      </main>
      <footer className="border-t border-slate-100 py-6 text-center text-xs text-slate-500">
        <p>© {new Date().getFullYear()} Boardmate · <Link to="/admin/login" className="hover:text-[#183b63]">Administrator access</Link></p>
      </footer>
    </div>
  )
}

export function RegistrationPage({ owner = false }: { owner?: boolean }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')

  async function continueWithGoogle() {
    setError('')
    setGoogleBusy(true)
    try {
      await registerWithGoogle(owner ? 'owner' : 'student')
      navigate('/', { replace: true })
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setGoogleBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    const data = new FormData(event.currentTarget)
    const fullName = String(data.get('fullName') || '').trim()
    const email = String(data.get('email') || '').trim()
    const phoneNumber = String(data.get('phoneNumber') || '').replace(/[\s()-]/g, '')
    const requiredErrors: Record<string, string> = {}
    if (!fullName) requiredErrors.fullName = 'Enter your full name.'
    if (!email) requiredErrors.email = 'Enter your email address.'
    if (!phoneNumber) requiredErrors.phoneNumber = 'Enter your mobile number.'
    if (!password) requiredErrors.password = 'Enter a password.'
    if (!confirmation) requiredErrors.confirmation = 'Confirm your password.'
    if (Object.keys(requiredErrors).length) return setFieldErrors(requiredErrors)
    if (!emailPattern.test(email)) return setFieldErrors({ email: 'Enter a valid email address.' })
    if (!sriLankanPhonePattern.test(phoneNumber)) return setFieldErrors({ phoneNumber: 'Enter a valid Sri Lankan mobile number, such as 0712345678 or +94712345678.' })
    if (!strongPasswordPattern.test(password)) return setFieldErrors({ password: 'Use at least 8 characters with uppercase and lowercase letters, a number, and a symbol.' })
    if (password !== confirmation) return setFieldErrors({ confirmation: 'Your passwords do not match.' })
    setBusy(true)
    try {
      const hasSession = await register({ fullName, email, phoneNumber, password, role: owner ? 'owner' : 'student' })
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

  return (
    <AuthCard title={owner ? 'Register as a boarding owner' : 'Create your student account'} description={owner ? 'Submit your details to request an owner account. Access is enabled after review.' : 'Create a free account and start building your student profile.'}>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        {error && <Alert>{error}</Alert>}
        {message && <Alert type="success">{message}</Alert>}
        <Field name="fullName" label="Full name" autoComplete="name" required maxLength={100} error={fieldErrors.fullName} onChange={() => setFieldErrors((current) => ({ ...current, fullName: '' }))} />
        <Field name="email" label="Email address" type="email" autoComplete="email" required error={fieldErrors.email} onChange={() => setFieldErrors((current) => ({ ...current, email: '' }))} />
        <Field name="phoneNumber" label="Sri Lankan mobile number" type="tel" autoComplete="tel" placeholder="071 234 5678" required error={fieldErrors.phoneNumber} onChange={() => setFieldErrors((current) => ({ ...current, phoneNumber: '' }))} />
        <Field name="password" label="Password" type="password" autoComplete="new-password" value={password} onChange={(event) => { setPassword(event.target.value); setFieldErrors((current) => ({ ...current, password: '' })) }} required hint="At least 8 characters, including upper- and lowercase letters, a number, and a symbol." error={fieldErrors.password} />
        <Field name="confirmation" label="Confirm password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => { setConfirmation(event.target.value); setFieldErrors((current) => ({ ...current, confirmation: '' })) }} required error={fieldErrors.confirmation} />
        {owner && <p className="rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900">Owner registrations are reviewed by an administrator. You can check your approval status after registration.</p>}
        <button className={`${primaryButtonClass} mt-1 w-full`} disabled={busy || googleBusy}>{busy ? 'Creating account…' : owner ? 'Submit registration request' : 'Create account'}</button>
      </form>
      <div className="my-5 flex items-center gap-3" aria-hidden="true">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>
      <button
        type="button"
        className="flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
        onClick={continueWithGoogle}
        disabled={busy || googleBusy}
      >
        <GoogleIcon />
        {googleBusy ? 'Connecting…' : 'Continue with Google'}
      </button>
      <p className="mt-5 text-center text-sm text-slate-500">Already have an account? <Link to={owner ? '/owner/login' : '/login'} className="font-semibold text-[#183b63] hover:underline">Sign in</Link></p>
      {!owner && <p className="mt-3 text-center text-sm text-slate-500">Are you a boarding owner? <Link to="/owner/register" className="font-semibold text-[#183b63] hover:underline">Register here</Link></p>}
    </AuthCard>
  )
}

export function LoginPage({ admin = false, owner = false }: { admin?: boolean; owner?: boolean }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { authUser, profile, loading, profileError } = useAuth()
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [logoutError, setLogoutError] = useState('')
  if (loading && authUser) return <Spinner />
  if (authUser && profileError) {
    return (
      <AuthCard title="We couldn’t verify your account" description="Your sign-in is active, but the account profile could not be loaded.">
        <Alert>{profileError}</Alert>
        {logoutError && <div className="mt-3"><Alert>{logoutError}</Alert></div>}
        <button className={`${secondaryButtonClass} mt-4 w-full`} onClick={async () => { try { await logout(); navigate('/') } catch (issue) { setLogoutError(getAppErrorMessage(issue)) } }}>Sign out</button>
      </AuthCard>
    )
  }
  if (authUser && !profile) return <Spinner label="Loading your account" />
  if (authUser && profile) {
    return <Navigate to={profile.role === 'admin' ? '/admin' : profile.role === 'owner' ? (profile.accountStatus === 'suspended' || profile.approvalStatus === 'rejected' ? '/owner/status' : '/owner') : profile.accountStatus === 'suspended' ? '/account-suspended' : '/student'} replace />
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

  async function continueWithGoogle() {
    setError('')
    setGoogleBusy(true)
    try {
      if (admin) await loginAsAdminWithGoogle()
      else await loginWithGoogle(owner ? 'owner' : 'student')
      const from = (location.state as { from?: string } | null)?.from
      navigate(admin ? '/admin' : from || '/', { replace: true })
    } catch (issue) {
      setError(getAppErrorMessage(issue))
    } finally {
      setGoogleBusy(false)
    }
  }

  return (
    <AuthCard admin={admin} title={admin ? 'Administrator sign in' : 'Welcome back'} description={admin ? 'Sign in with an administrator account provisioned by your platform administrator.' : 'Sign in to continue to your Boardmate account.'}>
      <form className="grid gap-4" onSubmit={submit}>
        {error && <Alert>{error}</Alert>}
        <Field name="email" label="Email address" type="email" autoComplete="email" required error={emailError} onChange={() => setEmailError('')} />
        <Field name="password" label="Password" type="password" autoComplete="current-password" required error={passwordError} onChange={() => setPasswordError('')} />
        {!admin && <div className="text-right"><Link to="/forgot-password" className="text-sm font-semibold text-[#183b63] hover:underline">Forgot password?</Link></div>}
        <button className={`${primaryButtonClass} w-full`} disabled={busy || googleBusy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <>
        <div className="my-5 flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">or</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
          onClick={continueWithGoogle}
          disabled={busy || googleBusy}
        >
          <GoogleIcon />
          {googleBusy ? 'Connecting…' : 'Continue with Google'}
        </button>
      </>
      {!admin && (
        <div className="mt-5 text-center text-sm text-slate-500">
          {owner ? <>Not registered as an owner? <Link to="/owner/register" className="font-semibold text-[#183b63] hover:underline">Create an owner account</Link></> : <>New to Boardmate? <Link to="/register" className="font-semibold text-[#183b63] hover:underline">Create an account</Link></>}
          <p className="mt-3">{owner ? <Link to="/login" className="font-semibold text-[#183b63] hover:underline">Student sign in</Link> : <Link to="/owner/login" className="font-semibold text-[#183b63] hover:underline">Boarding owner sign in</Link>}</p>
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
      <p className="mt-5 text-center text-sm"><Link to="/login" className="font-semibold text-[#183b63] hover:underline">Back to sign in</Link></p>
    </AuthCard>
  )
}

