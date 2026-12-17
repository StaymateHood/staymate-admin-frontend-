import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // The zip and dist are rebuilt while the dev server runs; watching them crashes Vite on Windows (EBUSY).
  server: { port: 5173, watch: { ignored: ['**/*.zip', '**/dist/**'] } },
})
