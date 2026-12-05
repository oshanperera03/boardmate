import { Building2 } from 'lucide-react'

export function PropertyPlaceholder({ imageUrl, alt = '' }: { imageUrl?: string; alt?: string }) {
  if (imageUrl) return <img src={imageUrl} alt={alt} className="h-40 w-full rounded-xl object-cover" />
  return <div className="flex h-40 items-center justify-center rounded-xl bg-gradient-to-br from-blue-50 to-slate-100 text-[#2b65a0]"><Building2 size={42} strokeWidth={1.5} /></div>
}
