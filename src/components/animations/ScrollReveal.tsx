import { useEffect, useRef, useState, type ReactNode } from 'react'

export function ScrollReveal({ children, className = '', id, replay = false }: { children: ReactNode; className?: string; id?: string; replay?: boolean }) {
  const sectionRef = useRef<HTMLElement>(null)
  const [isVisible, setIsVisible] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const section = sectionRef.current
    if (!section || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(([entry]) => {
      setIsVisible(entry.isIntersecting)
      if (entry.isIntersecting && !replay) {
        observer.unobserve(section)
      }
    }, { threshold: 0.12 })
    observer.observe(section)
    return () => observer.disconnect()
  }, [replay])

  return (
    <section ref={sectionRef} id={id} className={`scroll-reveal ${isVisible ? 'is-visible' : ''} ${className}`}>
      {children}
    </section>
  )
}
