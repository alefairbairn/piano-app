import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Port 4287 and host: true so `npm run dev` is reachable from a phone on the LAN.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 4287,
    strictPort: true,
  },
  preview: {
    host: true,
    port: 4287,
    strictPort: true,
  },
})
