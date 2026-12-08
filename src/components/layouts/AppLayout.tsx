import { useEffect, useRef, useState } from 'react'
import {
  Building2,
  Bell,
  CheckCircle2,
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
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { logout } from '../../services/auth/authService'
import { useAuth } from '../../contexts/AuthContext'
import { Alert, Brand } from '../common/UI'
import { getAppErrorMessage } from '../../utils/validation'
import { markAllNotificationsRead, markNotificationRead, subscribeToNotifications } from '../../services/bookings/bookingService'
import type { NotificationDocument } from '../../types/booking'

const linkStyle = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
    isActive ? 'bg-blue-50 text-[#183b63]' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`

export function AppLayout() {
  const { profile } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const [notificationError, setNotificationError] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notifications, setNotifications] = useState<NotificationDocument[]>([])
  const notificationsRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const role = profile?.role
  const unreadNotificationCount = notifications.filter((notification) => !notification.isRead).length
  const unreadNotificationBadge = unreadNotificationCount > 99 ? '99+' : String(unreadNotificationCount)

  useEffect(() => {
    if (!profile?.uid) return
    return subscribeToNotifications(profile.uid, setNotifications, setNotificationError)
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
        { to: '/admin/requests', label: 'Approval requests', icon: ClipboardList },
        { to: '/admin/properties', label: 'Property approvals', icon: Building2 },
        { to: '/admin/featured-listings', label: 'Property promotion approvals', icon: Sparkles },
        { to: '/admin/booking-payments', label: 'Booking payment approvals', icon: ClipboardList },
        { to: '/admin/credit-redemptions', label: 'Credit redemptions', icon: Wallet },
        { to: '/admin/users', label: 'Registered users', icon: Users },
        { to: '/admin/approved', label: 'Approved owners', icon: CheckCircle2 },
        { to: '/admin/rejected', label: 'Rejected owners', icon: Building2 },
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
    <div className="flex h-full flex-col">
      <div className="flex h-[72px] items-center justify-between border-b border-slate-100 px-5">
        <Brand />
        <button className="rounded-md p-2 text-slate-500 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu">
          <X size={20} />
        </button>
      </div>
      <div className="px-5 py-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">{role} workspace</p>
        <p className="mt-1 truncate text-sm font-semibold text-slate-800">{profile?.fullName}</p>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main navigation">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={linkStyle} onClick={() => setMobileOpen(false)}>
            <span className="relative inline-flex shrink-0">
              <Icon size={18} />
              {label === 'Notifications' && unreadNotificationCount > 0 && (
                <span className="absolute -right-2 -top-2 grid min-h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">
                  {unreadNotificationBadge}
                </span>
              )}
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-slate-100 p-3">
        {logoutError && <div className="mb-2"><Alert>{logoutError}</Alert></div>}
        <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100" onClick={handleLogout}>
          <LogOut size={18} /> Sign out
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#f7f9fc]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-white lg:block">{sidebar}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-slate-950/30" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">{sidebar}</aside>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur sm:px-8">
          <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu size={21} />
          </button>
          <span className="hidden text-sm font-medium text-slate-500 sm:block">A trusted place to find your next home</span>
          <div className="ml-auto flex items-center gap-3">
            <div ref={notificationsRef} className="relative">
              <button type="button" onClick={() => setNotificationsOpen((open) => !open)} className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label={`Notifications${unreadNotificationCount > 0 ? `, ${unreadNotificationCount} unread` : ''}`}>
                <Bell size={19} />
                {unreadNotificationCount > 0 && (
                  <span className="absolute -right-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">
                    {unreadNotificationBadge}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-[min(340px,calc(100vw-2.5rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-sm font-bold text-slate-900">Notifications</span>
                    {unreadNotificationCount > 0 && (
                      <button type="button" onClick={() => { if (profile?.uid) void markAllNotificationsRead(profile.uid) }} className="text-xs font-semibold text-[#183b63]">Mark all read</button>
                    )}
                  </div>
                  {notificationError && <div className="p-3"><Alert>{notificationError}</Alert></div>}
                  <div className="max-h-80 overflow-y-auto">
                    {notifications.length === 0 ? <p className="p-4 text-sm text-slate-500">No notifications yet.</p> : notifications.slice(0, 10).map((notification) => (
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
                        className={`block w-full border-b border-slate-100 px-4 py-3 text-left ${notification.isRead ? 'bg-white' : 'bg-blue-50/60'}`}
                      >
                        <p className="text-sm font-semibold text-slate-800">{notification.title}</p>
                        <p className="mt-1 text-xs leading-5 text-slate-500">{notification.message}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <span className="hidden max-w-[220px] truncate text-sm font-medium text-slate-700 sm:block">{profile?.email}</span>
            <div className="grid size-9 place-items-center rounded-full bg-blue-50 text-sm font-bold text-[#183b63]">{profile?.fullName?.charAt(0).toUpperCase()}</div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-10"><Outlet /></main>
      </div>
    </div>
  )
}
