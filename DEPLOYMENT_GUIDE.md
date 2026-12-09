# 🚀 Deployment Guide: Split Hosting (Vercel Frontend + Render / Railway Backend)

This guide shows you how to host the **Frontend on Vercel** and the **Backend on Render or Railway** with automatic, zero-config CORS support.

---

## 🏗️ Architecture Overview

```text
┌─────────────────────────────────┐           ┌──────────────────────────────────┐
│        VERCEL (Frontend)        │           │    RENDER / RAILWAY (Backend)    │
│  React 19 + Vite + Tailwind CSS │  ──────>  │  Node.js + Express + Gemini AI   │
│  https://your-app.vercel.app    │   (CORS)  │  https://your-backend.onrender...│
└─────────────────────────────────┘           └──────────────────────────────────┘
```

- **Frontend (Vercel)**: Fast global edge CDN for all HTML, React components, CSS, and printable student report cards.
- **Backend (Render or Railway)**: Handles Gemini 3.8 Flash image OCR extraction, background task queues, Supabase database synchronization, PDF building, and Google Sheets cloud exports.
- **CORS Handling**: The backend automatically allows all `*.vercel.app` domains, custom frontend URLs via `FRONTEND_URL`, credentials, and handles preflight `OPTIONS` requests seamlessly.

---

## 1️⃣ Deploying Backend to Render (Recommended)

### Option A: Using Render Web Service
1. Go to [render.com](https://render.com) and log in.
2. Click **New +** > **Web Service**.
3. Connect your GitHub repository.
4. Set the following settings:
   - **Name**: `teachers-pride-backend`
   - **Region**: Frankfurt (or nearest region)
   - **Branch**: `main`
   - **Root Directory**: Leave blank (uses repo root) or set to `backend`
   - **Runtime**: `Node` (Recommended) or `Docker`
   - **Build Command**: `npm install`
   - **Start Command**: `npx tsx server.ts`
   - **Health Check Path**: `/api/health`
5. Under **Environment Variables**, add:
   - `NODE_ENV` = `production`
   - `NODE_VERSION` = `22`
   - `PORT` = `10000`
   - `GEMINI_API_KEY` = *your Gemini API key from Google AI Studio*
   - `FRONTEND_URL` = `https://your-school.vercel.app` *(or leave blank; all `*.vercel.app` domains are automatically accepted)*
   - `VITE_SUPABASE_URL` = `https://jetqkqjxxzmfdjfuiyrc.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpldHFrcWp4eHptZmRqZnVpeXJjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5ODQ3NDUsImV4cCI6MjEwODU2MDc0NX0.vgwjFOBnfI-4vdN0MPb4-vR7A_lz9eHkHKrAp315ne0`
6. Click **Create Web Service**.
7. Once deployed, copy your backend URL (e.g. `https://teachers-pride-backend.onrender.com`).

> **💡 Resolving "Native WebSocket not found" on Render**:
> - Older Node runtimes (< Node 22) lack native global `WebSocket`, which Supabase Realtime checks on boot.
> - We added `ws` global polyfill and explicitly set the Supabase transport.
> - Added `NODE_VERSION: 22` in `render.yaml` and upgraded the Dockerfile to `node:22-slim` for native WebSocket support.

---

## 2️⃣ Deploying Backend to Railway (Alternative)

1. Go to [railway.app](https://railway.app) and log in.
2. Click **New Project** > **Deploy from GitHub repo**.
3. Select this repository.
4. Railway automatically detects `railway.json` and `Procfile`.
5. Under **Variables**, add:
   - `GEMINI_API_KEY` = *your Gemini API key*
   - `FRONTEND_URL` = `https://your-school.vercel.app`
   - `VITE_SUPABASE_URL` = `https://jetqkqjxxzmfdjfuiyrc.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...`
6. In **Settings** > **Networking**, click **Generate Domain** to get your public backend URL (e.g. `https://teachers-pride.up.railway.app`).

---

## 3️⃣ Deploying Frontend to Vercel

1. Go to [vercel.com](https://vercel.com) and log in.
2. Click **Add New...** > **Project**.
3. Import this repository.
4. Vercel automatically detects the Vite framework using `vercel.json`:
   - **Framework Preset**: `Vite`
   - **Build Command**: `vite build`
   - **Output Directory**: `dist`
5. Under **Environment Variables**, add:
   - `VITE_API_URL` = `https://teachers-pride-backend.onrender.com` *(paste your Render or Railway backend URL here!)*
6. Click **Deploy**.

---

## 🛡️ How CORS ("curs") is Handled

You don't need to worry about CORS errors:
1. **Dynamic Origin Matching**: The backend checks incoming request origins and automatically permits:
   - All `https://*.vercel.app` domains (both preview deployments and production).
   - Any custom domain specified in `FRONTEND_URL` or `ALLOWED_ORIGINS`.
   - Local development (`http://localhost:*`, `http://127.0.0.1:*`).
2. **Preflight Support**: `app.options("*", cors(corsOptions))` explicitly answers all browser preflight requests with `204 / 200 OK`.
3. **Transparent Fetch Proxy**: The frontend includes `src/utils/apiConfig.ts`, which automatically directs every `/api/*` call to your `VITE_API_URL` with proper credentials and headers.
4. **Health Check**: Test your backend anytime by opening:
   `https://your-backend.onrender.com/api/health`
