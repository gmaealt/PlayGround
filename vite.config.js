import { defineConfig } from 'vite';

// Static build served by `vite preview` behind the worker's public preview host.
export default defineConfig({
  base: './',
  server: { allowedHosts: true },
  preview: { allowedHosts: true }
});
