import { defineConfig, type Connect, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

// Vite must not resolve /api/config to the server-only TypeScript source.
// `vercel dev` routes these requests to real Functions before reaching Vite.
function localApi(): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const path = req.url?.split('?')[0]
    if (!path?.startsWith('/api/')) return next()
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    if (path === '/api/config' && req.method === 'GET') {
      res.end(JSON.stringify({ storageReady: false, authenticated: false, requiresAuth: false, localPreview: true }))
    } else {
      res.statusCode = 503
      res.end(JSON.stringify({ code: 'LOCAL_PREVIEW', error: '로컬 촬영 모드에서는 QR 공유를 사용할 수 없습니다. Vercel과 Supabase를 연결해 주세요.' }))
    }
  }
  return { name: 'local-api', configureServer: server => { server.middlewares.use(middleware) }, configurePreviewServer: server => { server.middlewares.use(middleware) } }
}
export default defineConfig({ plugins: [localApi(), vue(), tailwindcss()] })
