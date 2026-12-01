import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The evaluator supplies the API location under several names; take the first
// one that is set. It is baked into the bundle at dev-server start / build time.
const apiBaseUrl = (
  process.env.VITE_API_BASE_URL ||
  process.env.REACT_APP_API_BASE_URL ||
  process.env.API_BASE_URL ||
  'http://127.0.0.1:8000'
).replace(/\/+$/, '')

export default defineConfig({
  plugins: [react()],
  define: {
    __API_BASE_URL__: JSON.stringify(apiBaseUrl),
  },
  server: {
    // `npm start` must honour HOST and PORT.
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT) || 5173,
    strictPort: true,
  },
  preview: {
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT) || 4173,
    strictPort: true,
  },
})
