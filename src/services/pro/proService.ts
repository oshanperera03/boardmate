import { getSupabaseClient } from '../supabase/config'

export interface ProOwnerContact {
  name: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
}

export interface OwnerProAnalyticsItem {
  propertyId: string
  views7d: number
  views30d: number
  contactClicks7d: number
  contactClicks30d: number
  bookings30d: number
}

export type PropertyAnalyticsEventType = 'view' | 'whatsapp_click' | 'call_click'

export async function getProOwnerContact(propertyId: string): Promise<ProOwnerContact | null> {
  const { data, error } = await (await getSupabaseClient()).rpc('get_pro_property_owner_contact', {
    target_property_id: propertyId,
  })
  if (error) return null
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  if (!row.phone && !row.whatsapp && !row.email) return null
  return {
    name: typeof row.name === 'string' ? row.name : null,
    phone: typeof row.phone === 'string' ? row.phone : null,
    whatsapp: typeof row.whatsapp === 'string' ? row.whatsapp : null,
    email: typeof row.email === 'string' ? row.email : null,
  }
}

export async function recordPropertyAnalyticsEvent(
  propertyId: string,
  eventType: PropertyAnalyticsEventType,
): Promise<void> {
  try {
    await (await getSupabaseClient()).rpc('record_property_analytics_event', {
      target_property_id: propertyId,
      target_event_type: eventType,
    })
  } catch {
    // Non-blocking analytics
  }
}

export async function getOwnerProAnalytics(): Promise<OwnerProAnalyticsItem[]> {
  const { data, error } = await (await getSupabaseClient()).rpc('get_owner_pro_analytics')
  if (error || !Array.isArray(data)) return []
  return data.map((item) => {
    const row = item as Record<string, unknown>
    return {
      propertyId: String(row.property_id || ''),
      views7d: Number(row.views_7d || 0),
      views30d: Number(row.views_30d || 0),
      contactClicks7d: Number(row.contact_clicks_7d || 0),
      contactClicks30d: Number(row.contact_clicks_30d || 0),
      bookings30d: Number(row.bookings_30d || 0),
    }
  })
}
