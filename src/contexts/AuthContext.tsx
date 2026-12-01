import type { User as SupabaseUser } from '@supabase/supabase-js'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { getSupabaseClient } from '../services/supabase/config'
import { getUserProfile } from '../services/users/userService'
import type { UserProfile, UserRole } from '../types/user'

interface AuthContextValue {
  authUser: SupabaseUser | null
  profile: UserProfile | null
  loading: boolean
  profileError: string | null
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

async function loadAuthenticatedProfile(user: SupabaseUser): Promise<UserProfile> {
  const client = await getSupabaseClient()
  const googleRegistrationRole = sessionStorage.getItem('boardmate-google-registration-role')
  if (googleRegistrationRole === 'student' || googleRegistrationRole === 'owner') {
    const existingProfile = await getUserProfile(user.id)
    if (existingProfile?.role !== googleRegistrationRole) {
      const newOAuthAccount = Date.now() - new Date(user.created_at).getTime() < 15 * 60 * 1000
      if (existingProfile && (
        existingProfile.role !== 'student'
        || googleRegistrationRole !== 'owner'
        || !newOAuthAccount
      )) {
        sessionStorage.removeItem('boardmate-google-registration-role')
        await client.auth.signOut()
        throw new Error('This Google account is already registered with a different role.')
      }
      const { error } = await client.rpc('complete_google_registration', { requested_role: googleRegistrationRole })
      if (error) {
        sessionStorage.removeItem('boardmate-google-registration-role')
        await client.auth.signOut()
        throw error
      }
    }
    sessionStorage.removeItem('boardmate-google-registration-role')
  }

  const profile = await getUserProfile(user.id)
  if (!profile) throw new Error('Your account profile is missing. Please contact support.')

  const expectedRole = sessionStorage.getItem('boardmate-google-expected-role') as UserRole | null
  if (expectedRole) {
    sessionStorage.removeItem('boardmate-google-expected-role')
    if (profile.role !== expectedRole) {
      await client.auth.signOut()
      throw new Error(
        expectedRole === 'admin'
          ? 'This account is not authorized for administrator access.'
          : expectedRole === 'owner'
            ? 'This Google account is registered with a different role.'
            : 'This Google account is registered with a different role.',
      )
    }
  }
  if (profile.accountStatus === 'suspended') {
    await client.auth.signOut()
    throw new Error('This account has been suspended. Contact support for assistance.')
  }
  return profile
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authUser, setAuthUser] = useState<SupabaseUser | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState<string | null>(null)

  const refreshProfile = useCallback(async () => {
    const client = await getSupabaseClient()
    const { data: { user }, error } = await client.auth.getUser()
    if (error) throw error
    if (!user) {
      setProfile(null)
      return
    }
    const userProfile = await loadAuthenticatedProfile(user)
    setProfile(userProfile)
  }, [])

  useEffect(() => {
    let active = true
    let currentUserId: string | null = null

    async function updateUser(user: SupabaseUser | null) {
      if (!active) return
      currentUserId = user?.id ?? null
      setAuthUser(user)
      setProfile(null)
      setProfileError(null)
      if (!user) {
        setLoading(false)
        return
      }

      setLoading(true)
      try {
        const userProfile = await loadAuthenticatedProfile(user)
        if (active && currentUserId === user.id) setProfile(userProfile)
      } catch (error) {
        if (active && currentUserId === user.id) {
          setProfileError(error instanceof Error ? error.message : 'Unable to load your account.')
        }
      } finally {
        if (active && currentUserId === user.id) setLoading(false)
      }
    }

    let unsubscribe = () => {}
    void getSupabaseClient().then((client) => {
      if (!active) return
      client.auth.getSession().then(({ data, error }) => {
        if (error) {
          if (active) {
            setProfileError(error.message)
            setLoading(false)
          }
          return
        }
        void updateUser(data.session?.user ?? null)
      })
      const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
        window.setTimeout(() => { void updateUser(session?.user ?? null) }, 0)
      })
      unsubscribe = () => subscription.unsubscribe()
    }).catch((error: unknown) => {
      if (active) {
        setProfileError(error instanceof Error ? error.message : 'Unable to connect to Supabase.')
        setLoading(false)
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const value = useMemo(
    () => ({ authUser, profile, loading, profileError, refreshProfile }),
    [authUser, profile, loading, profileError, refreshProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}
