import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const apiBaseUrl = env.VITE_API_BASE_URL?.trim()

  if (mode === 'production') {
    if (!apiBaseUrl) {
      throw new Error('VITE_API_BASE_URL wajib disetel sebelum production build.')
    }
    if (!/^https:\/\//i.test(apiBaseUrl) || /localhost|127\.0\.0\.1/i.test(apiBaseUrl)) {
      throw new Error('VITE_API_BASE_URL production harus berupa URL HTTPS non-localhost.')
    }
  }

  return {
    plugins: [
      react(),
      tailwindcss()
    ],
  }
})

