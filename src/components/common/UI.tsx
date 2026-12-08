import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import boardmateLogo from '../../assets/boardmate-logo.png'

export function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="inline-flex items-center" aria-label="Boardmate home">
      <img
        src={boardmateLogo}
        alt="Boardmate"
        className={`h-11 w-auto max-w-[210px] object-contain ${light ? 'brightness-0 invert' : ''}`}
      />
    </Link>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: string
  error?: string
}

export function Field({ label, hint, error, id, ...props }: FieldProps) {
  const generatedId = useId()
  const inputId = id || props.name || generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined
  const describedBy = [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold text-slate-700">{label}</label>
      <input
        id={inputId}
        className={`h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 disabled:bg-slate-50 ${error ? 'border-rose-300 focus:border-rose-500 focus:ring-4 focus:ring-rose-100' : 'border-[#e8e1d8] focus:border-[#d36a45] focus:ring-4 focus:ring-[#d36a45]/15'}`}
        {...props}
        aria-invalid={error ? true : props['aria-invalid']}
        aria-describedby={describedBy}
      />
      {hint && <p id={hintId} className="text-xs leading-relaxed text-slate-500">{hint}</p>}
      {error && <p id={errorId} role="alert" className="text-sm text-rose-700">{error}</p>}
    </div>
  )
}

export function Alert({
  children,
  type = 'error',
}: {
  children: ReactNode
  type?: 'error' | 'success' | 'info'
}) {
  const styles = {
    error: 'border-rose-200 bg-rose-50 text-rose-800',
    success: 'border-[#ead1bf] bg-[#fdf2e9] text-[#945131]',
    info: 'border-[#ead1bf] bg-[#fff8f1] text-[#71442f]',
  }
  const Icon = type === 'error' ? AlertCircle : CheckCircle2
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-lg border p-3 text-sm ${styles[type]}`}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export function LoadingRegion({
  label,
  children,
  className = '',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div aria-busy="true" className={className}>
      <span role="status" className="sr-only">{label}</span>
      {children}
    </div>
  )
}

export function ContentFadeIn({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`content-fade-in ${className}`}>{children}</div>
}

export function SkeletonBlock({ className = '', as = 'div' }: { className?: string; as?: 'div' | 'span' }) {
  const Element = as
  return <Element aria-hidden="true" className={`skeleton-shimmer ${as === 'span' ? 'inline-block' : ''} ${className}`} />
}

export function SkeletonImage({ className = 'h-40 w-full rounded-xl' }: { className?: string }) {
  return <SkeletonBlock className={className} />
}

export function SkeletonHeading({ className = 'h-6 w-1/2' }: { className?: string }) {
  return <SkeletonBlock className={`rounded-lg ${className}`} />
}

export function SkeletonParagraph({ lines = 3, className = '' }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`space-y-2 ${className}`}>
      {Array.from({ length: lines }, (_, index) => (
        <SkeletonBlock key={index} className={`h-3 rounded-full ${index === lines - 1 ? 'w-4/5' : 'w-full'}`} />
      ))}
    </div>
  )
}

export function SkeletonButton({ className = 'w-32' }: { className?: string }) {
  return <SkeletonBlock className={`h-10 rounded-full ${className}`} />
}

export function SkeletonProfile({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`flex items-center gap-3 ${className}`}>
      <SkeletonBlock className="size-10 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <SkeletonBlock className="h-3.5 w-2/3 rounded-full" />
        <SkeletonBlock className="h-3 w-1/2 rounded-full" />
      </div>
    </div>
  )
}

export function SkeletonStat({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`rounded-[22px] border border-[#eee4d8] bg-white p-4 ${className}`}>
      <div className="flex items-center justify-between">
        <SkeletonBlock className="size-9 rounded-xl" />
        <SkeletonBlock className="h-5 w-20 rounded-full" />
      </div>
      <SkeletonBlock className="mt-4 h-8 w-16 rounded-lg" />
      <SkeletonBlock className="mt-2 h-3 w-28 rounded-full" />
    </div>
  )
}

export function SkeletonWidget({ rows = 3, className = '' }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`rounded-[24px] border border-[#e7e5df] bg-white px-5 sm:px-7 ${className}`}>
      <div className="border-b border-slate-100 py-5">
        <SkeletonHeading className="h-5 w-48" />
        <SkeletonBlock className="mt-2 h-3 w-64 max-w-full rounded-full" />
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-3 py-4">
            <SkeletonBlock className="size-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-3.5 w-2/3 rounded-full" />
              <SkeletonBlock className="h-3 w-1/2 rounded-full" />
            </div>
            <SkeletonBlock className="h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function SkeletonBoardingCard() {
  return (
    <article aria-hidden="true" className="overflow-hidden rounded-[24px] border border-[#e7e5df] bg-white p-0 shadow-[0_8px_30px_rgba(27,39,35,0.04)]">
      <SkeletonImage className="h-40 w-full rounded-none" />
      <div className="p-5">
        <SkeletonHeading className="h-5 w-2/3" />
        <SkeletonBlock className="mt-2 h-3 w-1/3 rounded-full" />
        <SkeletonBlock className="mt-3 h-3 w-24 rounded-full" />
        <SkeletonParagraph lines={2} className="mt-4" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <SkeletonBlock className="h-11 rounded-lg" />
          <SkeletonBlock className="h-11 rounded-lg" />
          <SkeletonBlock className="h-11 rounded-lg" />
          <SkeletonBlock className="h-11 rounded-lg" />
        </div>
        <div className="mt-4 flex justify-between border-t border-slate-100 pt-4">
          <SkeletonBlock className="h-3 w-28 rounded-full" />
          <SkeletonBlock className="size-5 rounded-full" />
        </div>
      </div>
    </article>
  )
}

export function SkeletonTable({ rows = 5, className = '' }: { rows?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`overflow-hidden rounded-xl border border-slate-200 bg-white ${className}`}>
      <div className="flex gap-5 bg-slate-50 px-5 py-3">
        {[1, 2, 3, 4].map((item) => <SkeletonBlock key={item} className="h-3 flex-1 rounded-full" />)}
      </div>
      <div className="divide-y divide-slate-100">
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="flex items-center gap-5 px-5 py-4">
            <SkeletonBlock className="h-9 w-1/4 rounded-lg" />
            <SkeletonBlock className="h-9 w-1/4 rounded-lg" />
            <SkeletonBlock className="h-9 w-1/4 rounded-lg" />
            <SkeletonBlock className="h-9 flex-1 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function SkeletonForm({ fields = 4, className = '' }: { fields?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 ${className}`}>
      <SkeletonHeading className="h-6 w-1/2" />
      <SkeletonParagraph lines={2} className="mt-3 max-w-lg" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {Array.from({ length: fields }, (_, index) => (
          <div key={index}>
            <SkeletonBlock className="mb-2 h-3 w-28 rounded-full" />
            <SkeletonBlock className="h-11 w-full rounded-xl" />
          </div>
        ))}
      </div>
      <div className="mt-6 flex justify-end"><SkeletonButton /></div>
    </div>
  )
}

export function PageTitleSkeleton() {
  return (
    <div aria-hidden="true" className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-[#e8e1d8] bg-white p-5 shadow-[0_8px_30px_rgba(47,37,29,0.04)] sm:p-7">
      <div className="flex-1">
        <SkeletonBlock className="mb-3 h-5 w-32 rounded-full" />
        <SkeletonHeading className="h-9 w-2/3 max-w-md" />
        <SkeletonBlock className="mt-3 h-4 w-full max-w-2xl rounded-full" />
      </div>
      <SkeletonButton />
    </div>
  )
}

export function DashboardSkeleton({ label = 'Loading dashboard' }: { label?: string }) {
  return (
    <LoadingRegion label={label} className="space-y-5">
      <div aria-hidden="true" className="relative overflow-hidden rounded-[28px] border border-[#eadfd3] bg-[#f7f1e8] p-7 sm:p-10">
        <SkeletonBlock className="h-4 w-32 rounded-full" />
        <SkeletonHeading className="mt-4 h-10 w-2/3 max-w-xl" />
        <SkeletonParagraph lines={2} className="mt-4 max-w-xl" />
        <div className="mt-6 flex gap-3"><SkeletonButton /><SkeletonButton className="w-28" /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((item) => <SkeletonStat key={item} />)}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <SkeletonWidget rows={3} />
        <SkeletonWidget rows={3} />
      </div>
    </LoadingRegion>
  )
}

export function PropertyDetailsSkeleton() {
  return (
    <LoadingRegion label="Loading property details">
      <PageTitleSkeleton />
      <div className="grid gap-5 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5">
          <SkeletonImage className="h-64 w-full rounded-xl" />
          <SkeletonHeading className="h-6 w-1/2" />
          <SkeletonParagraph lines={5} />
          <SkeletonForm fields={2} className="p-4" />
        </div>
        <div className="space-y-5">
          <SkeletonWidget rows={1} />
          <SkeletonWidget rows={2} />
          <SkeletonWidget rows={2} />
        </div>
      </div>
    </LoadingRegion>
  )
}

export function WorkspaceContentSkeleton({ label = 'Loading page' }: { label?: string }) {
  return (
    <LoadingRegion label={label} className="space-y-5">
      <PageTitleSkeleton />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <SkeletonWidget rows={3} />
        <SkeletonWidget rows={3} />
        <SkeletonWidget rows={3} />
      </div>
    </LoadingRegion>
  )
}

export function WorkspaceShellSkeleton() {
  return (
    <LoadingRegion label="Loading your workspace">
      <div className="min-h-screen bg-[#faf8f4]">
        <aside aria-hidden="true" className="fixed inset-y-0 left-0 hidden w-64 border-r border-[#eee8df] bg-white p-5 lg:block">
          <SkeletonBlock className="h-11 w-36 rounded-lg" />
          <div className="mt-8 flex items-center gap-3 rounded-2xl border border-[#eee8df] bg-[#faf7f2] p-3.5">
            <SkeletonBlock className="size-10 rounded-full" />
            <div className="flex-1 space-y-2"><SkeletonBlock className="h-3 w-3/4 rounded-full" /><SkeletonBlock className="h-2.5 w-1/2 rounded-full" /></div>
          </div>
          <div className="mt-8 space-y-3">{[1, 2, 3, 4, 5, 6].map((item) => <SkeletonBlock key={item} className="h-10 w-full rounded-xl" />)}</div>
        </aside>
        <div className="lg:pl-64">
          <header aria-hidden="true" className="flex h-[72px] items-center justify-between border-b border-[#eee8df] bg-white px-5 sm:px-8">
            <SkeletonBlock className="h-4 w-44 rounded-full" />
            <SkeletonProfile className="w-40" />
          </header>
          <main className="mx-auto w-full max-w-[1600px] px-5 py-7 sm:px-8 lg:px-12">
            <div aria-hidden="true" className="space-y-5">
              <PageTitleSkeleton />
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <SkeletonWidget rows={3} />
                <SkeletonWidget rows={3} />
                <SkeletonWidget rows={3} />
              </div>
            </div>
          </main>
        </div>
      </div>
    </LoadingRegion>
  )
}

export function PublicPageSkeleton() {
  return (
    <LoadingRegion label="Loading page">
      <div className="min-h-screen bg-[#faf8f4]">
        <header aria-hidden="true" className="flex h-[76px] items-center justify-between border-b border-[#eee8df] bg-white px-5 sm:px-8">
          <SkeletonBlock className="h-11 w-40 rounded-lg" />
          <div className="hidden gap-6 md:flex"><SkeletonBlock className="h-4 w-20 rounded-full" /><SkeletonBlock className="h-4 w-24 rounded-full" /><SkeletonButton className="w-32" /></div>
          <SkeletonBlock className="size-10 rounded-full md:hidden" />
        </header>
        <main className="mx-auto max-w-[1600px] space-y-8 px-5 py-8 sm:px-8 lg:px-12">
          <div aria-hidden="true" className="grid min-h-[70svh] items-center gap-8 lg:grid-cols-2">
            <div><SkeletonBlock className="h-6 w-44 rounded-full" /><SkeletonHeading className="mt-6 h-16 w-full max-w-xl" /><SkeletonHeading className="mt-3 h-16 w-3/4 max-w-lg" /><SkeletonParagraph lines={3} className="mt-6 max-w-lg" /><div className="mt-7 flex gap-3"><SkeletonButton /><SkeletonButton className="w-32" /></div></div>
            <SkeletonImage className="h-[420px] w-full rounded-[26px] sm:h-[500px]" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[1, 2, 3, 4].map((item) => <SkeletonWidget key={item} rows={2} />)}</div>
        </main>
      </div>
    </LoadingRegion>
  )
}

export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="relative isolate mb-7 flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-[22px] border border-[#e8e1d8] bg-gradient-to-br from-white via-white to-[#f8eee5] p-5 shadow-[0_8px_30px_rgba(47,37,29,0.04)] sm:p-7">
      <span aria-hidden="true" className="pointer-events-none absolute -right-10 -top-16 size-52 rounded-full border-[26px] border-[#d36a45]/[0.07]" />
      <div className="relative">
        {eyebrow && <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-[#fff0e6] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#a95636]"><span className="size-1.5 rounded-full bg-[#d36a45]" />{eyebrow}</p>}
        <h1 className="font-serif text-3xl font-medium tracking-tight text-[#242323] sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#77736e] sm:text-base">{description}</p>}
      </div>
      {action && <div className="relative">{action}</div>}
    </div>
  )
}

export function StatusPill({ children, tone = 'slate' }: { children: ReactNode; tone?: 'blue' | 'green' | 'amber' | 'red' | 'slate' }) {
  const tones = {
    blue: 'bg-[#f5ede4] text-[#4c4037] ring-[#d9c9b8]',
    green: 'bg-[#edf3e9] text-[#426240] ring-[#c6d6bd]',
    amber: 'bg-[#fff0e6] text-[#a95636] ring-[#e6c6b3]',
    red: 'bg-rose-50 text-rose-700 ring-rose-200',
    slate: 'bg-slate-100 text-slate-700 ring-slate-200',
  }
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${tones[tone]}`}>{children}</span>
}

export const primaryButtonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#c85d3b] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:bg-[#a9472a] hover:shadow-md focus:outline-none focus:ring-4 focus:ring-[#d36a45]/25 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0'

export const secondaryButtonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-[#e8e1d8] bg-white px-4 py-2 text-sm font-semibold text-[#373431] transition duration-300 hover:border-[#d36a45]/40 hover:bg-[#fff8f1] focus:outline-none focus:ring-4 focus:ring-[#d36a45]/15 disabled:cursor-not-allowed disabled:opacity-60'
