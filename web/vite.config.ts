import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
//
// Security headers live in vercel.json (JSON cannot carry comments, so the note is here):
// the CSP ships as Content-Security-Policy-Report-Only. FLIP AFTER 24H CLEAN: rename the
// header key to Content-Security-Policy with the identical value once the browser console /
// Vercel logs show no violations. Allowlisted hosts: Supabase (API + wss realtime + storage),
// R2 public bucket + *.r2.cloudflarestorage.com (presigned PUTs), Google Fonts, Unsplash.
// 'unsafe-inline' on style-src covers the Google Fonts stylesheet + React/Recharts inline styles.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: 3000,
  },
  esbuild:
    mode === 'production'
      ? {
          // Strip chatty logging from the shipped bundle; keep console.error/warn.
          pure: ['console.log', 'console.debug', 'console.info'],
          drop: ['debugger'],
        }
      : undefined,
}))
