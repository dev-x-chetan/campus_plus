# CampusPulse (`campus_plus`)

> A privacy-first, college-exclusive campus network built for **Indore Institute** students — featuring anonymous global chat, private direct messaging, group chats, societies, and admin moderation.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-10b981?style=for-the-badge)](https://chetandubliya197-creator.github.io/campus_plus/)
[![Backend API](https://img.shields.io/badge/API-Render-46e3b7?style=for-the-badge)](https://campuspulse-jnfo.onrender.com/ping)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](./LICENSE)

**Live App:** https://chetandubliya197-creator.github.io/campus_plus/  
**API Health Check:** https://campuspulse-jnfo.onrender.com/ping

---

## Features

- **College-Only Auth & OTP Verification** — Register with an `@indoreinstitute.com` email using 6-digit OTP verification, log in using either college email or College ID, and reset passwords securely.
- **Anonymous-First Networking** — Browse batchmates in **Discover**, send/accept/reject connection requests (`pending_sent` / `pending_received`), and unlock real identities only after connecting.
- **Global Campus Chat** — Real-time room powered by Socket.io with replies, edits, deletes, emoji reactions, emoji picker, image attachments (Cloudinary), and message rate limiting.
- **Private & Group Chats** — Real-time DMs (with client-side encrypted storage), read receipts, online status across multiple tabs, edit/delete, image uploads, and WhatsApp-style member-authorized group chats.
- **Campus Feed (Dashboard)** — Create, delete, like, and comment on campus updates.
- **Societies & Announcements** — Discover clubs by category, join/leave societies, share links, and view admin-posted society announcements.
- **Profile & Settings** — Persistent profile updates, Cloudinary avatar uploads, notification preferences, privacy controls, and password updates.
- **Admin Moderation Panel** — View users, review report counts, suspend/unsuspend accounts (blocks login & sockets), delete inappropriate global messages, create societies, and post announcements.
- **PWA Support** — Installable as a Progressive Web App on Android, iOS, and desktop, with automatic backend pre-warming on app open.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite, Tailwind CSS v4, Lucide Icons, Socket.io Client, CryptoJS, `vite-plugin-pwa` |
| **Backend** | Node.js, Express 5, Socket.io, MongoDB + Mongoose, JWT, bcryptjs, Helmet, `express-rate-limit` |
| **Media & Email** | Cloudinary (via Multer memory storage), Google Apps Script Web App (OTP email delivery) |
| **Deployment** | GitHub Pages (Frontend via GitHub Actions), Render (Backend API), MongoDB Atlas |

---

## Project Structure

```text
campus_plus/
├── .github/workflows/
│   ├── deploy.yml          # GitHub Pages auto-deploy
│   └── ci.yml              # Build & backend syntax check
├── public/                 # PWA icons & static assets
├── src/
│   ├── components/         # Auth, Dashboard, GlobalChat, PrivateChat, Discover, Societies, Admin, etc.
│   ├── context/            # AppContext (auth, REST APIs, Socket.io state)
│   ├── hooks/              # useLocalStorage
│   ├── utils/              # Client-side message encryption helper
│   └── config.js           # API_BASE_URL & email regex config
└── backend/
    ├── config/             # MongoDB & Cloudinary config
    ├── controllers/        # auth, user, chat, privateChat, group, post, society, admin
    ├── middleware/         # JWT protect & adminProtect
    ├── models/             # Mongoose schemas
    ├── routes/             # Express API routes
    ├── server.js           # Express + Socket.io entry point
    └── .env.example        # Required environment variables template
```

---

## Local Setup

### 1. Clone the repository
```bash
git clone https://github.com/chetandubliya197-creator/campus_plus.git
cd campus_plus
```

### 2. Frontend setup
```bash
npm install
```
Optionally create a `.env` file in the root to point at a local backend:
```env
VITE_API_URL=http://localhost:5000
```
Run the frontend:
```bash
npm run dev
```

### 3. Backend setup
```bash
cd backend
npm install
cp .env.example .env
```
Fill in your credentials inside `backend/.env`, then start the API server:
```bash
npm run dev
```

*(Optional)* Seed initial societies:
```bash
node seedSocieties.js
```

---

## Environment Variables (`backend/.env`)

| Variable | Description |
|---|---|
| `PORT` | Server port (default: `5000`) |
| `NODE_ENV` | `development` or `production` (controls secure cookie flags) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret key for signing JWT tokens |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `GOOGLE_SCRIPT_URL` | Google Apps Script Web App URL for OTP emails |
| `ALLOWED_ORIGINS` | Optional comma-separated extra CORS origins |

---

## Security & Privacy Note

- Authentication supports both `Authorization: Bearer` tokens and `httpOnly` cookies; suspended or deleted users are rejected on both REST and Socket.io connections.
- Private messages are encrypted client-side before storage to avoid storing plain text in MongoDB. Note that this currently uses symmetric conversation-key encryption rather than full zero-knowledge key-pair E2EE.
- Group chat room joins and messages verify group membership on the server.
- Duplicate user reports are prevented server-side, and admin accounts are protected from auto-suspension.

---

## License

This project is licensed under the [MIT License](./LICENSE).

---

Solo project designed, developed, and deployed by **Chetan Dubliya**.
