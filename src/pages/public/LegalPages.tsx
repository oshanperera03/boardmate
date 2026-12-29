import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Brand, primaryButtonClass, secondaryButtonClass } from '../../components/common/UI'

export function PublicSiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#faf8f4] text-[#242323]">
      <header className="sticky top-0 z-20 border-b border-[#eee8df] bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Brand />
          <nav className="flex items-center gap-3 sm:gap-5" aria-label="Public navigation">
            <Link to="/" className="text-sm font-medium text-[#625d57] transition hover:text-[#242323]">Home</Link>
            <Link to="/boardings" className="text-sm font-medium text-[#625d57] transition hover:text-[#242323]">Browse</Link>
            <Link to="/about" className="hidden text-sm font-medium text-[#625d57] transition hover:text-[#242323] sm:inline">About</Link>
            <Link to="/contact" className="hidden text-sm font-medium text-[#625d57] transition hover:text-[#242323] sm:inline">Contact</Link>
            <Link to="/login" className={`${secondaryButtonClass} !min-h-9 !px-4 !text-xs`}>Sign in</Link>
            <Link to="/register" className={`${primaryButtonClass} hidden !min-h-9 !px-4 !text-xs sm:inline-flex`}>Get started</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14">{children}</main>
      <footer className="border-t border-[#eee8df] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-[#625d57] sm:px-8">
          <p>&copy; {new Date().getFullYear()} BoardMate. Student accommodation finder in Sri Lanka.</p>
          <div className="flex flex-wrap gap-5">
            <Link to="/boardings" className="hover:text-[#a95636]">Browse boardings</Link>
            <Link to="/about" className="hover:text-[#a95636]">About</Link>
            <Link to="/contact" className="hover:text-[#a95636]">Contact</Link>
            <Link to="/privacy" className="hover:text-[#a95636]">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-[#a95636]">Terms of Service</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

function LegalCard({ title, eyebrow, children }: { title: string; eyebrow: string; children: ReactNode }) {
  return (
    <PublicSiteLayout>
      <article className="mx-auto max-w-3xl rounded-2xl border border-[#e7e5df] bg-white p-6 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a95636]">{eyebrow}</p>
        <h1 className="mt-2 font-serif text-3xl tracking-tight text-[#242323] sm:text-4xl">{title}</h1>
        <div className="mt-6 space-y-5 text-sm leading-7 text-slate-600">{children}</div>
      </article>
    </PublicSiteLayout>
  )
}

export function AboutPage() {
  return (
    <LegalCard eyebrow="About us" title="About BoardMate">
      <p>BoardMate connects university students across Sri Lanka with verified boarding places near major campuses including SLIIT Malabe, University of Moratuwa, University of Colombo, University of Kelaniya, University of Sri Jayewardenepura, University of Peradeniya, and University of Ruhuna.</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">How it works</h2>
      <p>Students can browse approved boarding listings for free, compare rent and facilities, and request a visit directly with the owner. Owners list their properties, manage room availability, and optionally upgrade to BoardMate Pro for priority search placement, direct WhatsApp/call buttons, and live listing analytics.</p>
      <div className="flex flex-wrap gap-3 pt-2">
        <Link to="/boardings" className={primaryButtonClass}>Browse boardings</Link>
        <Link to="/owner/register" className={secondaryButtonClass}>List your property</Link>
      </div>
    </LegalCard>
  )
}

export function ContactPage() {
  return (
    <LegalCard eyebrow="Support" title="Contact us">
      <p>Have a question about listing your boarding, upgrading to BoardMate Pro, or reporting an issue with a listing? Reach out to our team.</p>
      <div className="grid gap-4 rounded-xl bg-[#faf8f4] p-5 sm:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Email</p>
          <p className="mt-1 font-semibold text-slate-900">support@boardmate.lk</p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Response time</p>
          <p className="mt-1 font-semibold text-slate-900">Within 1–2 business days</p>
        </div>
      </div>
      <p>When contacting us about a property or account, please include the property name and your registered email address so we can help you quickly.</p>
    </LegalCard>
  )
}

export function PrivacyPolicyPage() {
  return (
    <LegalCard eyebrow="Legal" title="Privacy Policy">
      <p>Last updated: December 2026</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">Information we collect</h2>
      <p>When you create a student or owner account, we collect your name, email address, phone number, and any property or booking details you choose to submit.</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">How we use information</h2>
      <p>We use this information to display approved boarding listings, send booking and visit notifications between students and owners, verify owner accounts, and provide optional BoardMate Pro analytics.</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">Cookies and third-party advertising</h2>
      <p>BoardMate may use cookies and third-party advertising services such as Google AdSense on public pages. Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s prior visits to this website or other websites. You can opt out of personalized advertising by visiting Google Ads Settings.</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">Contact</h2>
      <p>For privacy requests or account deletion, email us at support@boardmate.lk.</p>
    </LegalCard>
  )
}

export function TermsOfServicePage() {
  return (
    <LegalCard eyebrow="Legal" title="Terms of Service">
      <p>Last updated: December 2026</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">Listing accuracy</h2>
      <p>Boarding owners are responsible for keeping rent, availability, facilities, photos, and location details accurate and up to date. BoardMate reserves the right to remove misleading or inappropriate listings.</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">Direct arrangements</h2>
      <p>BoardMate helps students discover boarding places and schedule visits. All rental agreements and payments happen directly between students and property owners. Always inspect the property in person and keep receipts for any payments made.</p>
      <h2 className="pt-2 text-lg font-bold text-slate-900">BoardMate Pro</h2>
      <p>Owners may optionally purchase BoardMate Pro to promote approved properties with priority search placement, a Pro badge, direct contact buttons, and analytics for the selected period.</p>
    </LegalCard>
  )
}
