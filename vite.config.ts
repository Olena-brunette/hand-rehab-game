import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Production CSP (plan "Privacy CSP", constitution III): build only, so the dev server keeps HMR. */
const PRODUCTION_CSP = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:";

function productionCsp(): Plugin {
  return {
    name: 'rehab-production-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: PRODUCTION_CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  plugins: [react(), productionCsp()],
  server: {
    port: 5173,
    strictPort: true,
  },
});
