import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { demoPlugin } from './demo/plugin.ts'

export default defineConfig(({ mode }) => {
  const target = loadEnv(mode, process.cwd(), 'AUTH_').AUTH_API_TARGET
  const proxy = target
    ? Object.fromEntries(
        ['/api', '/oauth2', '/login/oauth2', '/.well-known', '/userinfo'].map((route) => [
          route,
          { target, changeOrigin: false },
        ]),
      )
    : undefined
  return {
    plugins: [react(), tailwindcss(), !target && demoPlugin()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { proxy },
    preview: { proxy },
  }
})
