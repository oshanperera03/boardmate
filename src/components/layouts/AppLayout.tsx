import { Suspense, useEffect, useRef, useState } from 'react'
import {
  Building2,
  Bell,
  CircleUserRound,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { logout } from '../../services/auth/authService'
import { useAuth } from '../../contexts/AuthContext'
import { Alert, Brand, LoadingRegion, SkeletonBlock, WorkspaceContentSkeleton } from '../common/UI'
import { getAppErrorMessage } from '../../utils/validation'
import { markAllNotificationsRead, markNotificationRead, subscribeToNotifications } from '../../services/bookings/bookingService'
import type { NotificationDocument } from '../../types/booking'

const linkStyle = ({ isActive }: { isActive: boolean }) =>
  `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-[#242323] text-white shadow-[0_8px_24px_rgba(36,35,35,0.14)]' : 'text-[#625d57] hover:bg-[#faf6f0] hover:text-[#292522]'
  }`

export function AppLayout() {
  const { profile } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [notificationError, setNotificationError] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState<NotificationDocument[]>([])
  const [notificationsLoadedUid, setNotificationsLoadedUid] = useState<string | null>(null)
  const notificationsLoading = Boolean(profile?.uid && notificationsLoadedUid !== profile.uid)
  const notificationsRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const location = useLocation()
  const role = profile?.role
  const unreadNotificationCount = notifications.filter((notification) => !notification.isRead).length
  const unreadNotificationBadge = unreadNotificationCount > 99 ? '99+' : String(unreadNotificationCount)

  useEffect(() => {
    if (!profile?.uid) return
    return subscribeToNotifications(profile.uid, (items) => {
      setNotifications(items)
      setNotificationError('')
      setNotificationsLoadedUid(profile.uid)
    }, (error) => {
      setNotificationError(error)
      setNotificationsLoadedUid(profile.uid)
    })
  }, [profile?.uid])

  useEffect(() => {
    if (!notificationsOpen) return

    function handlePointerDown(event: PointerEvent) {
      if (!notificationsRef.current?.contains(event.target as Node)) {
        setNotificationsOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setNotificationsOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [notificationsOpen])
  const nav: Array<{ to: string; label: string; icon: LucideIcon; end?: boolean }> = role === 'admin'
    ? [
        { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
        { to: '/admin/requests', label: 'Owner management', icon: ClipboardList },
        { to: '/admin/properties', label: 'Property approvals', icon: Building2 },
        { to: '/admin/featured-listings', label: 'Property promotion approvals', icon: Sparkles },
        { to: '/admin/booking-payments', label: 'Booking payment approvals', icon: ClipboardList },
        { to: '/admin/credit-redemptions', label: 'Credit redemptions', icon: Wallet },
        { to: '/admin/users', label: 'Registered users', icon: Users },
      ]
    : role === 'owner'
      ? profile?.accountStatus === 'active' && (profile.approvalStatus === 'approved' || profile.approvalStatus === 'pending')
        ? [
          { to: '/owner', label: 'Dashboard', icon: LayoutDashboard, end: true },
          { to: '/owner/properties', label: 'Properties', icon: Building2 },
          { to: '/owner/rooms', label: 'Room management', icon: Building2 },
          { to: '/owner/featured', label: 'Promote a property', icon: Sparkles },
          { to: '/owner/bookings', label: 'Booking management', icon: ClipboardList },
          { to: '/owner/profile', label: 'Profile', icon: CircleUserRound },
          { to: '/owner/settings', label: 'Settings', icon: Settings },
          ]
        : [{ to: '/owner/settings', label: 'Settings', icon: Settings }]
      : [
          { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
          { to: '/student/search', label: 'Find accommodation', icon: Building2 },
          { to: '/student/bookings', label: 'My bookings', icon: ClipboardList },
          { to: '/student/credits', label: 'Booking credits', icon: Wallet },
          { to: '/student/settings', label: 'Settings', icon: Settings },
        ]

  async function handleLogout() {
    try {
      await logout()
      navigate('/')
    } catch (error) {
      setLogoutError(getAppErrorMessage(error))
    }
  }

  const sidebar = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-[76px] items-center justify-between border-b border-[#eee8df] px-5">
        <Brand />
        <button className="rounded-full p-2 text-slate-500 transition hover:bg-[#faf6f0] hover:text-[#292522] lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu">
          <X size={20} />
        </button>
      </div>
      <div className="mx-3 mt-5 flex items-center gap-3 rounded-2xl border border-[#eee8df] bg-[#faf7f2] p-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f7dfd1] font-serif text-lg font-semibold text-[#a95636]">{profile?.fullName?.charAt(0).toUpperCase()}</span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[#242323]">{profile?.fullName}</p>
          <p className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#a95636]">{role} workspace</p>
        </div>
      </div>
      <p className="px-5 pb-2 pt-7 text-[10px] font-bold uppercase tracking-[0.2em] text-[#aaa39a]">Workspace</p>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main navigation">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={linkStyle} onClick={() => setMobileOpen(false)}>
            <span className="relative inline-flex shrink-0">
              <Icon size={18} className="text-[#bc6445] transition-transform group-hover:scale-105" />
              {label === 'Notifications' && unreadNotificationCount > 0 && (
                <span className="absolute -right-2 -top-2 grid min-h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">
                  {unreadNotificationBadge}
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">{label}</span>
            <span className="ml-auto size-1.5 rounded-full bg-[#e8a181] opacity-0 transition-opacity group-[.active]:opacity-100" />
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-[#eee8df] p-3">
        {logoutError && <div className="mb-2"><Alert>{logoutError}</Alert></div>}
        <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#625d57] transition hover:bg-[#faf6f0] hover:text-[#292522]" onClick={handleLogout}>
          <LogOut size={18} /> Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#faf8f4]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-[#eee8df] lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-slate-950/30" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
          <aside className="absolute inset-y-0 left-0 w-72 shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-[#eee8df]/80 bg-white/95 px-5 backdrop-blur-xl sm:px-8">
          <button className="rounded-xl p-2 text-slate-600 transition hover:bg-[#faf6f0] hover:text-[#292522] lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu size={21} />
          </button>
          <div className="hidden items-center gap-3 sm:flex">
            <span className="size-2 rounded-full bg-[#c85d3b]" />
            <span className="font-serif text-lg text-[#242323]">Your next step starts here.</span>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div ref={notificationsRef} className="relative">
              <button type="button" onClick={() => setNotificationsOpen((open) => !open)} className="relative rounded-xl border border-transparent p-2 text-slate-600 transition hover:border-[#eee8df] hover:bg-[#faf6f0] hover:text-[#292522]" aria-label={`Notifications${unreadNotificationCount > 0 ? `, ${unreadNotificationCount} unread` : ''}`}>
                <Bell size={19} />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">
                    {unreadNotificationBadge}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-[min(360px,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-[#eee8df] bg-white shadow-[0_20px_60px_rgba(36,35,35,0.14)]">
                  <div className="flex items-center justify-between border-b border-[#eee8df] px-4 py-3.5">
                    <span className="font-serif text-lg text-[#242323]">Notifications</span>
                    {unreadNotificationCount > 0 && (
                      <button type="button" onClick={() => { if (profile?.uid) void markAllNotificationsRead(profile.uid) }} className="text-xs font-semibold text-[#a95636]">Mark all read</button>
                    )}
                  </div>
                  {notificationError && <div className="p-3"><Alert>{notificationError}</Alert></div>}
                  <div className="max-h-80 overflow-y-auto">
                    {notificationsLoading ? (
                      <LoadingRegion label="Loading notifications" className="space-y-4 p-4">
                        {[1, 2, 3].map((item) => <div key={item} aria-hidden="true" className="space-y-2 border-b border-[#eee8df] pb-4"><SkeletonBlock className="h-3 w-2/3 rounded-full" /><SkeletonBlock className="h-3 w-full rounded-full" /><SkeletonBlock className="h-3 w-4/5 rounded-full" /></div>)}
                      </LoadingRegion>
                    ) : notifications.length === 0 ? <p className="p-4 text-sm text-slate-500">No notifications yet.</p> : notifications.slice(0, 10).map((notification) => (
                      <button
                        key={notification.id}
                        type="button"
                        onClick={() => {
                          if (notification.id && !notification.isRead) void markNotificationRead(notification.id)
                          setNotificationsOpen(false)
                          if (notification.type === 'featured_property_payment' || notification.type === 'featured_listing_payment') navigate('/admin/featured-listings')
                          else if (notification.type === 'booking_credit_redemption') navigate(role === 'admin' ? '/admin/credit-redemptions' : '/student/credits')
                          else if (notification.bookingId || notification.relatedBookingId) navigate(role === 'owner' ? '/owner/bookings' : '/student/bookings')
                          else navigate(role === 'owner' ? '/owner' : role === 'admin' ? '/admin' : '/student')
                        }}
                        className={`block w-full border-b border-[#eee8df] px-4 py-3 text-left transition hover:bg-[#faf6f0] ${notification.isRead ? 'bg-white' : 'bg-[#fff4eb]'}`}
                      >
                        <p className="text-sm font-semibold text-[#242323]">{notification.title}</p>
                        <p className="mt-1 text-xs leading-5 text-[#77736e]">{notification.message}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <span className="hidden max-w-[220px] truncate text-sm font-medium text-[#625d57] sm:block">{profile?.email}</span>
            <div className="grid size-9 place-items-center rounded-full bg-[#242323] font-serif text-sm font-bold text-white">{profile?.fullName?.charAt(0).toUpperCase()}</div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] px-5 py-7 sm:px-8 lg:px-12">
          <div key={location.pathname} className="workspace-page-enter min-w-0">
            <Suspense fallback={<WorkspaceContentSkeleton label="Loading workspace page" />}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
