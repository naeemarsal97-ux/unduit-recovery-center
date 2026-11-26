import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' keeps the build portable (Netlify, Vercel, GitHub Pages sub-paths).
export default defineConfig({
  plugins: [react()],
  base: './',
});
