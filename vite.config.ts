import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// Solo en el sitio compilado: el navegador bloquea cualquier conexión o script de otro origen.
const csp = {
  name: 'csp',
  apply: 'build' as const,
  transformIndexHtml: () => [
    {
      tag: 'meta',
      injectTo: 'head-prepend' as const,
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content: "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; form-action 'none'",
      },
    },
  ],
}

// Base relativa: funciona en GitHub Pages (/personal-hub/) y en cualquier otra carpeta.
export default defineConfig({
  base: './',
  // Nada incrustado como data:, que la política de seguridad bloquearía para las fuentes.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  plugins: [
    react(),
    tailwindcss(),
    csp,
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,json}'] },
      manifest: {
        name: 'Personal Hub',
        short_name: 'Hub',
        description: 'Centro de control de mis aplicaciones personales.',
        lang: 'es',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#040a10',
        theme_color: '#040a10',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], environment: 'node', setupFiles: ['fake-indexeddb/auto'] },
})
