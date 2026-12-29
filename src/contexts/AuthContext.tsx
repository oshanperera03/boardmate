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
const IDLE_TIMEOUT_MS = 30 * 60 * 1000
const IDLE_CHECK_INTERVAL_MS = 15 * 1000
const ACTIVITY_WRITE_INTERVAL_MS = 60 * 1000

function activityStorageKey(userId: string): string {
  return `boardmate:last-activity:${userId}`
}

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
  if (profile.role === 'owner' && profile.email) {
    const pendingKey = `boardmate:pending-owner-properties:${profile.email.trim().toLowerCase()}`
    try {
      const raw = localStorage.getItem(pendingKey)
      if (raw) {
        const pendingProperties = JSON.parse(raw) as Array<{
          propertyName: string
          city: string
          address: string
          genderPolicy: 'boys' | 'girls' | 'mixed'
          nearbyCampuses?: string[]
          nearbyCampus?: string
          description: string
        }>
        for (const property of pendingProperties) {
          if (!property?.propertyName?.trim() || !property?.city?.trim() || !property?.address?.trim()) continue
          const campuses = Array.isArray(property.nearbyCampuses)
            ? property.nearbyCampuses
            : property.nearbyCampus
              ? [property.nearbyCampus]
              : []
          await client.from('properties').insert({
            owner_id: user.id,
            property_name: property.propertyName.trim(),
            description: (property.description || '').trim(),
            property_type: 'boarding',
            gender_policy: property.genderPolicy || 'mixed',
            facilities: [],
            images: [],
            location: {
              address: property.address.trim(),
              city: property.city.trim(),
              nearbyCampuses: campuses.map((name) => ({ name, distance: '' })),
            },
            approval_status: 'approved',
          })
        }
        localStorage.removeItem(pendingKey)
      }
    } catch {
      // Non-blocking auto-create
    }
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
      if (user) {
        const key = activityStorageKey(user.id)
        const lastActivity = Number(window.localStorage.getItem(key))
        if (Number.isFinite(lastActivity) && lastActivity > 0 && Date.now() - lastActivity >= IDLE_TIMEOUT_MS) {
          const client = await getSupabaseClient()
          const { error } = await client.auth.signOut()
          if (error && active) {
            setProfileError(`Your session expired, but we couldn’t sign you out: ${error.message}`)
            setLoading(false)
          }
          return
        }
        if (!Number.isFinite(lastActivity) || lastActivity <= 0) {
          window.localStorage.setItem(key, String(Date.now()))
        }
      }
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
      const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session?.user) {
          window.localStorage.setItem(activityStorageKey(session.user.id), String(Date.now()))
        }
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

  useEffect(() => {
    if (!authUser) return
    const key = activityStorageKey(authUser.id)
    let signingOut = false

    function checkIdle(): boolean {
      const lastActivity = Number(window.localStorage.getItem(key))
      if (!Number.isFinite(lastActivity) || lastActivity <= 0) {
        window.localStorage.setItem(key, String(Date.now()))
        return false
      }
      if (Date.now() - lastActivity < IDLE_TIMEOUT_MS) return false
      if (!signingOut) {
        signingOut = true
        void (async () => {
          try {
            const client = await getSupabaseClient()
            const { error } = await client.auth.signOut()
            if (error) throw error
          } catch (error) {
            signingOut = false
            setProfileError(error instanceof Error ? error.message : 'Your session expired, but sign-out failed.')
          }
        })()
      }
      return true
    }

    function recordActivity() {
      if (checkIdle()) return
      const lastActivity = Number(window.localStorage.getItem(key))
      if (!Number.isFinite(lastActivity) || Date.now() - lastActivity >= ACTIVITY_WRITE_INTERVAL_MS) {
        window.localStorage.setItem(key, String(Date.now()))
      }
    }

    const activityEvents: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'mousemove', 'touchstart', 'scroll']
    activityEvents.forEach((event) => window.addEventListener(event, recordActivity, { passive: true }))
    const intervalId = window.setInterval(checkIdle, IDLE_CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', checkIdle)
    window.addEventListener('focus', checkIdle)
    checkIdle()

    return () => {
      activityEvents.forEach((event) => window.removeEventListener(event, recordActivity))
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', checkIdle)
      window.removeEventListener('focus', checkIdle)
    }
  }, [authUser])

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
