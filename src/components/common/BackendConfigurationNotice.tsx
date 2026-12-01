import { useEffect, useState } from 'react'
import { Alert } from './UI'
import { checkSupabaseConnection, isSupabaseConfigured } from '../../services/supabase/config'

export function BackendConfigurationNotice() {
  const [supabaseStatus, setSupabaseStatus] = useState<'checking' | 'connected' | 'error'>(
    isSupabaseConfigured ? 'checking' : 'error',
  )
  const [supabaseError, setSupabaseError] = useState<string | null>(
    isSupabaseConfigured
      ? null
      : 'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env.local.',
  )

  useEffect(() => {
    if (!isSupabaseConfigured) return

    let active = true
    checkSupabaseConnection().then(
      () => {
        if (active) setSupabaseStatus('connected')
      },
      (error: unknown) => {
        if (!active) return
        setSupabaseStatus('error')
        setSupabaseError(error instanceof Error ? error.message : 'Unable to reach Supabase.')
      },
    )
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      {supabaseStatus === 'error' && (
        <div className="mx-auto max-w-3xl p-3">
          <Alert>{supabaseError}</Alert>
        </div>
      )}
    </>
  )
}
