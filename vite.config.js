import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Transform file di background saat server start, jadi browser tidak menunggu
    warmup: {
      clientFiles: [
        './src/main.jsx',
        './src/App.jsx',
        './src/features/**/*.jsx',
        './src/components/**/*.jsx',
      ],
    },
  },
  optimizeDeps: {
    // Cegah "optimized dependencies changed, reloading" saat tab lazy pertama dibuka
    include: [
      'react',
      'react-dom/client',
      'dexie',
      'dexie-react-hooks',
      'lucide-react',
      '@dnd-kit/core',
      'katex',
      '@google/genai',
      'pdfjs-dist',
    ],
  },
})