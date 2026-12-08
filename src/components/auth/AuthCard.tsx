import type { ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Brand } from '../common/UI'

export function AuthCard({
  children,
  title,
  description,
  admin = false,
}: {
  children: ReactNode
  title: string
  description: string
  admin?: boolean
}) {
  return (
    <div className="min-h-screen bg-[#faf8f4]">
      <header className="mx-auto flex h-[76px] max-w-[1600px] items-center px-5 sm:px-8 lg:px-12"><Brand /></header>
      <main className="mx-auto grid max-w-[1400px] gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1fr_440px] lg:items-center lg:gap-16 lg:pb-24">
        <div className="hidden lg:block">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-[#fff0e6] px-3 py-1.5 text-xs font-semibold text-[#a95636]">
            <ShieldCheck size={15} /> A better way to find your place
          </div>
          <h1 className="max-w-xl font-serif text-5xl font-medium leading-[1.08] tracking-tight text-[#242323]">
            Find a place that feels like <span className="text-[#c85d3b]">home.</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-[#77736e]">A trusted community connecting Sri Lankan students with boarding owners.</p>
          <div className="mt-10 flex items-center gap-4 text-sm text-[#5b5650]">
            <span className="grid size-10 place-items-center rounded-xl bg-white text-[#c85d3b] shadow-sm"><ShieldCheck size={19} /></span>
            {admin ? 'Secure access for authorized administrators only' : 'Your account and information are kept secure'}
          </div>
        </div>
        <section className="mx-auto w-full max-w-[440px] rounded-[22px] border border-[#eee4d8] bg-white p-6 shadow-[0_12px_42px_rgba(62,48,37,0.08)] sm:p-8">
          <div className="mb-6">
            <h2 className="font-serif text-2xl font-semibold tracking-tight text-[#242323]">{title}</h2>
            <p className="mt-1.5 text-sm leading-6 text-slate-500">{description}</p>
          </div>
          {children}
        </section>
      </main>
    </div>
  )
}
