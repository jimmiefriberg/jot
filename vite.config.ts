import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    target: 'safari16',
    chunkSizeWarningLimit: 2000,
    // Ships the licenses of bundled libraries (some, like docx-preview's Apache-2.0, ask for it).
    license: { fileName: 'third-party-licenses.md' },
  },
});
