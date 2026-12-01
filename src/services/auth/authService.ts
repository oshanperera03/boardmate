import type { RegistrationInput, UserRole } from '../../types/user'
import { getUserProfile } from '../users/userService'
import { getSupabaseClient } from '../supabase/config'

async function assertRole(role: UserRole, errorMessage: string): Promise<void> {
  const { data: { user }, error: userError } = await (await getSupabaseClient()).auth.getUser()
  if (userError) throw userError
  if (!user) throw new Error('Please sign in again.')
  const profile = await getUserProfile(user.id)
  if (profile?.role !== role) {
    await (await getSupabaseClient()).auth.signOut()
    throw new Error(errorMessage)
  }
}

export async function register(input: RegistrationInput): Promise<boolean> {
  const { data, error } = await (await getSupabaseClient()).auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        fullName: input.fullName,
        phoneNumber: input.phoneNumber,
        role: input.role,
      },
    },
  })
  if (error) throw error
  return Boolean(data.session)
}

export async function login(email: string, password: string): Promise<void> {
  const { error } = await (await getSupabaseClient()).auth.signInWithPassword({ email, password })
  if (error) throw error
}

async function startGoogleLogin(storageKey: string, value: string): Promise<void> {
  sessionStorage.setItem(storageKey, value)
  try {
    const client = await getSupabaseClient()
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) throw error
    if (!data.url) throw new Error('Google sign-in could not be started.')
  } catch (error) {
    sessionStorage.removeItem(storageKey)
    throw error
  }
}

export async function loginWithGoogle(expectedRole: 'student' | 'owner' = 'student'): Promise<void> {
  await startGoogleLogin('boardmate-google-expected-role', expectedRole)
}

export async function registerWithGoogle(role: 'student' | 'owner'): Promise<void> {
  await startGoogleLogin('boardmate-google-registration-role', role)
}

export async function loginAsAdmin(email: string, password: string): Promise<void> {
  await login(email, password)
  await assertRole('admin', 'This account is not authorized for administrator access.')
}

export async function loginAsAdminWithGoogle(): Promise<void> {
  await startGoogleLogin('boardmate-google-expected-role', 'admin')
}

export async function logout(): Promise<void> {
  const { error } = await (await getSupabaseClient()).auth.signOut()
  if (error) throw error
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await (await getSupabaseClient()).auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/login`,
  })
  if (error) throw error
}
