import { defineConfig } from 'vite';

export default defineConfig({
  // Since we renamed login.html to index.html, we should tell Vite about it
  build: {
    rollupOptions: {
      input: {
        main: './index.html',
        dashboard: './app.html',
      },
    },
  },
});
