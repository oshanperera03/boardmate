import type { UserProfile } from '../../types/user'
import { getSupabaseClient } from '../supabase/config'

interface ProfileRow {
  id: string
  full_name: string
  email: string
  phone_number: string
  role: UserProfile['role']
  approval_status: UserProfile['approvalStatus']
  account_status: UserProfile['accountStatus']
  rejection_reason: string | null
  created_at: string
  updated_at: string
}

export function toProfile(row: ProfileRow): UserProfile {
  return {
    uid: row.id,
    fullName: row.full_name,
    email: row.email,
    phoneNumber: row.phone_number,
    role: row.role,
    approvalStatus: row.approval_status,
    accountStatus: row.account_status,
    rejectionReason: row.rejection_reason ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const { data, error } = await (await getSupabaseClient())
    .from('profiles')
    .select('*')
    .eq('id', uid)
    .maybeSingle()
  if (error) throw error
  return data ? toProfile(data as ProfileRow) : null
}

export async function updateOwnProfile(
  uid: string,
  fullName: string,
  phoneNumber: string,
): Promise<void> {
  const client = await getSupabaseClient()
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!user || user.id !== uid) throw new Error('You can only update your own profile.')
  const { error } = await client.from('profiles').update({
    full_name: fullName,
    phone_number: phoneNumber,
    updated_at: new Date().toISOString(),
  }).eq('id', uid)
  if (error) throw error
}

export async function getAllUsers(): Promise<UserProfile[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as ProfileRow[]).map(toProfile)
}

export async function getPendingOwners(): Promise<UserProfile[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('profiles')
    .select('*')
    .eq('role', 'owner')
    .eq('approval_status', 'pending')
  if (error) throw error
  return (data as ProfileRow[]).map(toProfile)
}

export async function getOwners(status: 'approved' | 'rejected'): Promise<UserProfile[]> {
  const { data, error } = await (await getSupabaseClient())
    .from('profiles')
    .select('*')
    .eq('role', 'owner')
    .eq('approval_status', status)
  if (error) throw error
  return (data as ProfileRow[]).map(toProfile)
}

export async function getOwner(uid: string): Promise<UserProfile | null> {
  const user = await getUserProfile(uid)
  return user?.role === 'owner' ? user : null
}

export async function reviewOwner(
  uid: string,
  decision: 'approve' | 'reject',
  reason?: string,
): Promise<void> {
  const normalizedReason = reason?.trim() || null
  if (decision === 'reject' && !normalizedReason) {
    throw new Error('A reason is required when rejecting an owner.')
  }
  if (normalizedReason && normalizedReason.length > 1000) {
    throw new Error('The rejection reason is too long.')
  }
  const { error } = await (await getSupabaseClient()).rpc('admin_review_owner', {
    target_uid: uid,
    decision,
    reason: normalizedReason,
  })
  if (error) throw error
}

export async function suspendOwner(uid: string): Promise<void> {
  const { error } = await (await getSupabaseClient()).rpc('admin_suspend_owner', { target_uid: uid })
  if (error) throw error
}
