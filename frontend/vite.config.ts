import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:3000',
      // La pantalla de autorizar (/oauth/authorize) es de la web.
      '/oauth/token': 'http://127.0.0.1:3000',
      '/oauth/revoke': 'http://127.0.0.1:3000',
      // Federación (en producción lo reparte el proxy inverso).
      '/.well-known': 'http://127.0.0.1:3000',
      '/nodeinfo': 'http://127.0.0.1:3000',
      '/users': 'http://127.0.0.1:3000',
      '/inbox': 'http://127.0.0.1:3000',
    },
  },
});
