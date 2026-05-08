import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './', // CRITICAL for electron file:// routing
  plugins: [
    react()
  ],
});
