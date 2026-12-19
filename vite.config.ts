import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'engine', test: /node_modules[\\/]three[\\/]/ },
            { name: 'react', test: /node_modules[\\/](?:react|react-dom|react-reconciler)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/]gsap[\\/]/ },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 800,
  },
})
