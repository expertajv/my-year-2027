import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The port is fixed on purpose. localStorage belongs to one exact address,
// so if the port moved, the planner would open looking empty.
export default defineConfig({
  base: './', // works at any address, including a GitHub Pages folder
  plugins: [react(), tailwindcss()],
  server: { port: 2027, strictPort: true },
  preview: { port: 2027, strictPort: true },
});
