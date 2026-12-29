import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute, AuthenticatedRedirect } from './components/auth/ProtectedRoute'
import { AppLayout } from './components/layouts/AppLayout'
import { PublicPageSkeleton } from './components/common/UI'

const LandingPage = lazy(() => import('./pages/public/PublicPages').then((module) => ({ default: module.LandingPage })))
const PublicSiteLayout = lazy(() => import('./pages/public/LegalPages').then((module) => ({ default: module.PublicSiteLayout })))
const AboutPage = lazy(() => import('./pages/public/LegalPages').then((module) => ({ default: module.AboutPage })))
const ContactPage = lazy(() => import('./pages/public/LegalPages').then((module) => ({ default: module.ContactPage })))
const PrivacyPolicyPage = lazy(() => import('./pages/public/LegalPages').then((module) => ({ default: module.PrivacyPolicyPage })))
const TermsOfServicePage = lazy(() => import('./pages/public/LegalPages').then((module) => ({ default: module.TermsOfServicePage })))
const RegistrationPage = lazy(() => import('./pages/public/PublicPages').then((module) => ({ default: module.RegistrationPage })))
const LoginPage = lazy(() => import('./pages/public/PublicPages').then((module) => ({ default: module.LoginPage })))
const ForgotPasswordPage = lazy(() => import('./pages/public/PublicPages').then((module) => ({ default: module.ForgotPasswordPage })))

const AdminDashboard = lazy(() => import('./pages/admin/AdminPages').then((module) => ({ default: module.AdminDashboard })))
const OwnerRequestsPage = lazy(() => import('./pages/admin/AdminPages').then((module) => ({ default: module.OwnerRequestsPage })))
const PropertyRequestsPage = lazy(() => import('./pages/admin/AdminPages').then((module) => ({ default: module.PropertyRequestsPage })))
const FeaturedListingApprovalsPage = lazy(() => import('./pages/admin/FeaturedListingApprovalsPage').then((module) => ({ default: module.FeaturedListingApprovalsPage })))
const OwnerDetailsPage = lazy(() => import('./pages/admin/AdminPages').then((module) => ({ default: module.OwnerDetailsPage })))
const RegisteredUsersPage = lazy(() => import('./pages/admin/AdminPages').then((module) => ({ default: module.RegisteredUsersPage })))

const StudentDashboard = lazy(() => import('./pages/student/StudentPages').then((module) => ({ default: module.StudentDashboard })))
const StudentSettingsPage = lazy(() => import('./pages/student/StudentPages').then((module) => ({ default: module.StudentSettingsPage })))
const StudentSearchPage = lazy(() => import('./pages/student/DiscoveryPages').then((module) => ({ default: module.StudentSearchPage })))
const StudentPropertyDetailsPage = lazy(() => import('./pages/student/DiscoveryPages').then((module) => ({ default: module.StudentPropertyDetailsPage })))
const StudentBookingsPage = lazy(() => import('./pages/shared/BookingPages').then((module) => ({ default: module.StudentBookingsPage })))
const BookingRequestPage = lazy(() => import('./pages/shared/BookingPages').then((module) => ({ default: module.BookingRequestPage })))

const OwnerDashboard = lazy(() => import('./pages/owner/OwnerPages').then((module) => ({ default: module.OwnerDashboard })))
const OwnerPropertiesPage = lazy(() => import('./pages/owner/OwnerPages').then((module) => ({ default: module.OwnerPropertiesPage })))
const FeaturedListingPage = lazy(() => import('./pages/owner/FeaturedListingPage').then((module) => ({ default: module.FeaturedListingPage })))
const OwnerPropertyFormPage = lazy(() => import('./pages/owner/OwnerPages').then((module) => ({ default: module.OwnerPropertyFormPage })))
const OwnerProfilePage = lazy(() => import('./pages/owner/OwnerPages').then((module) => ({ default: module.OwnerProfilePage })))
const OwnerSettingsPage = lazy(() => import('./pages/owner/OwnerPages').then((module) => ({ default: module.OwnerSettingsPage })))
const OwnerRoomsPage = lazy(() => import('./pages/owner/RoomPages').then((module) => ({ default: module.OwnerRoomsPage })))
const RoomFormPage = lazy(() => import('./pages/owner/RoomPages').then((module) => ({ default: module.RoomFormPage })))
const RoomDetailsPage = lazy(() => import('./pages/owner/RoomPages').then((module) => ({ default: module.RoomDetailsPage })))
const OwnerBookingsPage = lazy(() => import('./pages/shared/BookingPages').then((module) => ({ default: module.OwnerBookingsPage })))

const AccountSuspendedPage = lazy(() => import('./pages/shared/RolePages').then((module) => ({ default: module.AccountSuspendedPage })))

function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-5">
      <div className="text-center"><p className="text-sm font-bold uppercase tracking-widest text-[#a95636]">404</p><h1 className="mt-2 text-2xl font-bold text-slate-900">Page not found</h1><a href="/" className="mt-4 inline-block text-sm font-semibold text-[#a95636]">Back to home</a></div>
    </main>
  )
}

export default function App() {
  return (
    <Suspense fallback={<PublicPageSkeleton />}>
      <Routes>
      <Route element={<AuthenticatedRedirect />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/register" element={<RegistrationPage />} />
        <Route path="/owner/register" element={<RegistrationPage owner />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/owner/login" element={<LoginPage owner />} />
        <Route path="/admin/login" element={<LoginPage admin />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/boardings" element={<PublicSiteLayout><StudentSearchPage /></PublicSiteLayout>} />
      <Route path="/boardings/:propertyId" element={<PublicSiteLayout><StudentPropertyDetailsPage /></PublicSiteLayout>} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/terms" element={<TermsOfServicePage />} />
      <Route path="/account-suspended" element={<AccountSuspendedPage />} />
      <Route path="/owner/pending" element={<Navigate to="/owner" replace />} />
      <Route path="/owner/status" element={<Navigate to="/owner/settings" replace />} />

      <Route element={<ProtectedRoute role="student" />}>
        <Route element={<AppLayout />}>
          <Route path="/student" element={<StudentDashboard />} />
          <Route path="/student/search" element={<StudentSearchPage />} />
          <Route path="/student/properties/:propertyId" element={<StudentPropertyDetailsPage />} />
          <Route path="/student/properties/:propertyId/book/:roomId" element={<BookingRequestPage />} />
          <Route path="/student/bookings" element={<StudentBookingsPage />} />
          <Route path="/student/profile" element={<Navigate to="/student/settings" replace />} />
          <Route path="/student/settings" element={<StudentSettingsPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="owner" ownerGate="dashboard" />}>
        <Route element={<AppLayout />}>
          <Route path="/owner" element={<OwnerDashboard />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="owner" ownerGate="settings" />}>
        <Route element={<AppLayout />}>
          <Route path="/owner/settings" element={<OwnerSettingsPage />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute role="owner" ownerGate="approved" />}>
        <Route element={<AppLayout />}>
          <Route path="/owner/properties" element={<OwnerPropertiesPage />} />
          <Route path="/owner/featured" element={<FeaturedListingPage />} />
          <Route path="/owner/properties/new" element={<OwnerPropertyFormPage />} />
          <Route path="/owner/rooms" element={<OwnerRoomsPage />} />
          <Route path="/owner/rooms/new" element={<RoomFormPage />} />
          <Route path="/owner/rooms/:roomId" element={<RoomDetailsPage />} />
          <Route path="/owner/rooms/:roomId/edit" element={<RoomFormPage />} />
          <Route path="/owner/bookings" element={<OwnerBookingsPage />} />
          <Route path="/owner/profile" element={<OwnerProfilePage />} />
          <Route path="/owner/profile/:propertyId" element={<StudentPropertyDetailsPage ownerPreview />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute role="admin" />}>
        <Route element={<AppLayout />}>
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/requests" element={<OwnerRequestsPage />} />
          <Route path="/admin/properties" element={<PropertyRequestsPage />} />
          <Route path="/admin/featured-listings" element={<FeaturedListingApprovalsPage />} />
          <Route path="/admin/owners/:uid" element={<OwnerDetailsPage />} />
          <Route path="/admin/users" element={<RegisteredUsersPage />} />
          <Route path="/admin/approved" element={<Navigate to="/admin/requests?status=approved" replace />} />
          <Route path="/admin/rejected" element={<Navigate to="/admin/requests?status=rejected" replace />} />
        </Route>
      </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}
