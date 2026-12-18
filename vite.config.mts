import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { renderStaticHtmlFiles } from './src/seo/staticHtml';

/**
 * D9-B: after the production build writes index.html, emit per-route HTML
 * with route-specific head metadata, plus the noindex app shell and 404 page
 * used by vercel.json. Build-only; the dev server is unchanged.
 */
function seoStaticHtml(): Plugin {
  return {
    name: 'carbonlite-seo-static-html',
    apply: 'build',
    writeBundle(options) {
      const outDir = options.dir;
      if (!outDir) throw new Error('carbonlite-seo-static-html: missing output directory');
      const indexHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
      for (const [file, html] of Object.entries(renderStaticHtmlFiles(indexHtml))) {
        writeFileSync(join(outDir, file), html);
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), seoStaticHtml()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;

          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router-dom/')) {
            return 'vendor-react';
          }

          if (id.includes('/html2canvas/')) {
            return 'vendor-html2canvas';
          }

          if (id.includes('/jspdf/') || id.includes('/jspdf-autotable/')) {
            return 'vendor-pdf';
          }

          if (id.includes('/xlsx/')) {
            return 'vendor-spreadsheet';
          }

          if (id.includes('/@sentry/')) {
            return 'vendor-monitoring';
          }

          if (id.includes('/posthog-js/')) {
            return 'vendor-analytics';
          }

          return undefined;
        },
      },
    },
  },
  server: {
     host: true,
    port: 5173,
    proxy: {
      
      // proxy API requests during dev to your Nest server on 3333
      '/api': 'http://localhost:3333',
    },
      hmr: {
      overlay: false,
    },
  },
});
