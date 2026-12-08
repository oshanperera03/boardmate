import { useState } from 'react'
import { Building2 } from 'lucide-react'
import { SkeletonBlock } from '../common/UI'

export function PropertyPlaceholder({
  imageUrl,
  alt = '',
  className = 'h-40 w-full rounded-xl',
}: {
  imageUrl?: string
  alt?: string
  className?: string
}) {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const loaded = imageUrl !== undefined && loadedUrl === imageUrl
  const loadFailed = imageUrl !== undefined && failedUrl === imageUrl

  if (!imageUrl || loadFailed) {
    return (
      <div role={loadFailed ? 'img' : undefined} aria-label={loadFailed ? `${alt || 'Property'} image unavailable` : undefined} className={`flex flex-col items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-blue-50 to-slate-100 text-[#2b65a0] ${className}`}>
        <Building2 size={42} strokeWidth={1.5} />
        {loadFailed && <span className="text-xs font-medium">Image unavailable</span>}
      </div>
    )
  }

  return (
    <div aria-busy={!loaded} className={`relative overflow-hidden rounded-xl bg-slate-100 ${className}`}>
      {!loaded && <SkeletonBlock className="absolute inset-0 rounded-xl" />}
      {!loaded && <span role="status" className="sr-only">Loading property image</span>}
      <img
        src={imageUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoadedUrl(imageUrl)}
        onError={() => setFailedUrl(imageUrl)}
        className={`size-full object-cover transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  )
}
