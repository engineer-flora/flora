import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://www.flora.sarl',
  output: 'static',
  vite: {
    plugins: [tailwindcss()],
  },
});
