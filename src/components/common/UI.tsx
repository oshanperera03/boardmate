import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, CheckCircle2, LoaderCircle } from 'lucide-react'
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

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-500" role="status">
      <LoaderCircle className="size-5 animate-spin" />
      {label}…
    </div>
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
