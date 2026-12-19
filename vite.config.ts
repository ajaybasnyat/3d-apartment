import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { furnitureImport } from './server/furnitureImport.ts'

export default defineConfig(({ mode }) => ({
  // Only ANTHROPIC_* and FURNITURE_IMPORT_* from .env files reaches the server code (never the browser bundle).
  plugins: [react(), furnitureImport(loadEnv(mode, process.cwd(), ['ANTHROPIC_', 'FURNITURE_IMPORT_']))],
}))
