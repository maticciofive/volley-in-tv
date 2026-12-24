import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/volley-in-tv/',   // ← IL NOME ESATTO DEL REPO, con slash finali
})
