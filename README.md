# BoardMate - Student Boarding Finder Platform

A modern, full-stack boarding finder website built for Sri Lankan university students and boarding owners. BoardMate makes it easy for students to discover nearby accommodation, compare rooms, and schedule visits directly with owners — with zero commission on bookings.

---

## 🎯 Problem Statement

University students and boarding owners in Sri Lanka often struggle with:

* Scattered boarding listings across social media groups with outdated availability
* Lack of clear filters by campus, distance, gender policy, and price
* High friction when owners are asked to pay booking commissions
* No simple way for owners to manage rooms, visits, and listing visibility in one place
* No direct, structured way to promote featured boarding properties

## 🚀 Solution Overview

BoardMate provides a clean, practical platform with:

* **Public boarding directory** accessible without login (SEO & AdSense ready)
* **Direct student-to-owner booking workflow** (find → request visit → owner accepts or reschedules)
* **2-step owner onboarding** that automatically creates approved properties during registration
* **BoardMate Pro** optional promotion tier (LKR 200 / 7 days via bank transfer) with top search placement, Pro badge, direct WhatsApp/call buttons, and live analytics
* **Role-based dashboards** for Students, Owners, and Administrators

---

## ✨ Key Features

### Public Directory & Legal Pages
* Browse and search approved boardings at `/boardings` without logging in
* Filter by campus, distance, price range, room type, gender policy, and facilities
* Public property details & available room views at `/boardings/:propertyId`
* AdSense-ready public pages: `/about`, `/contact`, `/privacy`, and `/terms`

### Student Workspace
* Submit booking and visit requests directly with zero commission
* Track booking and visit status (`pending`, `accepted`, `rescheduled`, `completed`, `cancelled`)
* Leave ratings and reviews after completed stays
* Real-time in-app notifications

### Owner Workspace
* 2-step registration capturing personal details and property details (auto-created on sign-up or first sign-in after email confirmation)
* Room management with occupancy, pricing, facilities, and photo uploads
* Accept, reschedule, or reject student visit requests with real-time notifications
* **BoardMate Pro** upgrades (bank transfer proof upload) with:
  * Top placement ahead of standard listings
  * Highlighted **Pro** badge on search cards
  * Direct **WhatsApp** & **Call owner** buttons on the listing
  * Live **Pro Property Analytics** (views, contact clicks, and booking inquiries)

### Administrator Workspace
* Platform overview dashboard with live user and promotion metrics
* Owner account management (approve, reject, suspend)
* BoardMate Pro bank-transfer proof review & approval
* Registered users directory

---

## 🛠️ Tech Stack

### Frontend
* **React 18** & **TypeScript**
* **Vite** for fast development and production builds
* **Tailwind CSS** for responsive modern styling
* **React Router** for client-side routing & protected routes
* **Lucide React** for icons

### Backend & Database
* **Supabase** (PostgreSQL, Auth, Storage, Realtime)
* **Row Level Security (RLS)** for role-based data protection
* **PostgreSQL RPC Functions** for bookings, visits, stats, and Pro analytics

### Deployment
* **Vercel** (SPA configuration via `vercel.json`)
* Environment variables for secure Supabase configuration

---

## 🏗️ System Architecture

```text
├── React + TypeScript + Vite (Frontend)
│   ├── Public Pages (/, /boardings, /about, /contact, /privacy, /terms)
│   ├── Student Workspace (/student/*)
│   ├── Owner Workspace (/owner/*)
│   └── Admin Workspace (/admin/*)
│
└── Supabase (Backend)
    ├── Auth (Email confirmation & role-based profiles)
    ├── PostgreSQL + RLS (profiles, properties, rooms, bookings, reviews, Pro)
    ├── Storage (Property & room photos, Pro transfer proofs)
    └── Realtime (Live in-app notifications)
```

---

## 🚀 Installation Guide

### Prerequisites
* Node.js 18+
* A Supabase project

### Setup Instructions

1. **Clone the repository**
   ```bash
   git clone https://github.com/Shamodoshan/boardmate.git
   cd boardmate
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   Copy `.env.example` to `.env.local` and fill in your Supabase URL and anon key.

4. **Set up the database**
   Run the clean launch schema in your Supabase SQL Editor:
   ```text
   supabase/migrations/20261229000000_boardmate_launch_schema.sql
   ```

5. **Run the development server**
   ```bash
   npm run dev
   ```

6. **Build for production**
   ```bash
   npm run build
   ```

---

## 📂 Project Structure

```text
boardmate/
├── public/                 # Static assets
├── src/
│   ├── assets/             # Logos and favicon
│   ├── components/         # Reusable UI, layouts, auth guards
│   ├── constants/          # Campuses and bank transfer details
│   ├── contexts/           # AuthContext (session + owner onboarding sync)
│   ├── pages/
│   │   ├── admin/          # Admin dashboard, owner & Pro approvals
│   │   ├── owner/          # Properties, rooms, BoardMate Pro
│   │   ├── public/         # Landing page, legal pages
│   │   ├── shared/         # Bookings & suspended account pages
│   │   └── student/        # Discovery, dashboard, settings
│   ├── services/           # Supabase service modules
│   ├── types/              # TypeScript domain types
│   ├── utils/              # Financial, distance, validation helpers
│   ├── App.tsx             # Route definitions
│   └── main.tsx            # App entry point
├── supabase/
│   ├── functions/          # Edge functions
│   └── migrations/         # Single clean launch schema
├── .env.example            # Example environment variables
├── package.json            # Dependencies and scripts
└── vercel.json             # Deployment configuration
```

---

## 🔒 Security Considerations

* **Authentication:** Managed securely via Supabase Auth with email confirmation
* **Row Level Security (RLS):** Enforced on all tables; anonymous users can only read approved public listings and available rooms
* **Security Definer Helpers:** Controlled RPCs for bookings, visits, stats, and Pro analytics without exposing private tables
* **Environment Variables:** Credentials kept out of version control
* **Input Validation:** Client- and server-side validation on all forms and database functions

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 👥 Author & Credits

* **Developer:** Shamod Oshan
* **Built With:** React, TypeScript, Tailwind CSS, Vite, Supabase
