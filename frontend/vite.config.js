import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Link previews need the site's full address
process.env.VITE_SITE_URL ||= 'http://localhost:5173';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
