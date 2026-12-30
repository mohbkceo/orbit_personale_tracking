import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Annual from './lp/annual/Annual.jsx';

function annualRoute(server) {
  server.middlewares.use((req, _res, next) => {
    req.url = req.url.replace(/^\/lp\/annual\/?(?=\?|$)/, '/lp/annual/index.html');
    next();
  });
}

// Render the campaign at build time. Only the small interaction module ships.
const annualPage = {
  name: 'annual-page',
  configureServer: annualRoute,
  configurePreviewServer: annualRoute,
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      return html.includes('<!--annual-->')
        ? html.replace('<!--annual-->', renderToStaticMarkup(createElement(Annual)))
        : html;
    },
  },
};

export default defineConfig({
  plugins: [annualPage, react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:5000' } },
  build: {
    sourcemap: true,
    rollupOptions: {
      input: ['index.html', 'lp/annual/index.html'],
      output: { manualChunks: { motion: ['motion/react'] } },
    },
  },
});
