import { defineConfig, loadEnv } from 'vite'
import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.DEGOO_API_PROXY || 'http://127.0.0.1:' + (env.PORT || '4000')
  const web = new URL(env.WEB_URL || 'http://localhost:5173')
  const localWeb = ['localhost', '127.0.0.1', '[::1]'].includes(web.hostname)

  return {
    plugins: [react(), tailwind()],
    server: {
      port: localWeb && web.port ? Number(web.port) : 5173,
      strictPort: true,
      proxy: { '/api': apiTarget, '/socket.io': { target: apiTarget, ws: true } },
    },
  }
})
