import type { SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey)

let supabaseClient: Promise<SupabaseClient> | null = null

export function getSupabaseClient(): Promise<SupabaseClient> {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('Supabase URL and publishable key are required.')
  }
  if (!supabaseClient) {
    supabaseClient = import('@supabase/supabase-js')
      .then(({ createClient }) => createClient(supabaseUrl, supabasePublishableKey))
  }
  return supabaseClient
}

export async function checkSupabaseConnection(): Promise<void> {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('Supabase URL and publishable key are required.')
  }

  const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/rest/v1/public_discoverable_properties?select=id&limit=0`, {
    headers: {
      apikey: supabasePublishableKey,
      Authorization: `Bearer ${supabasePublishableKey}`,
    },
  })
  if (!response.ok) {
    const detail = response.status === 404
      ? 'Apply the Boardmate Supabase database migration first.'
      : `Supabase project check failed (${response.status}).`
    throw new Error(detail)
  }
}
