import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Dev no Windows via caminho curto (8.3) confunde o fs.allow do Vite
    fs: { strict: false },
  },
})
