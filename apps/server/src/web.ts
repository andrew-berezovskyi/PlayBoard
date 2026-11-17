import { readFile } from 'node:fs/promises';
import { config } from './config';
import { pageHtml } from './public-html';
import { publicPages } from '../../../packages/shared/src/public-pages';
import staticFiles from '@fastify/static';
import type { FastifyInstance } from 'fastify';
import { resolve } from 'node:path';

// A single origin keeps session cookies and Socket.IO on the same HTTPS host.
export async function registerWeb(app: FastifyInstance, root = resolve('dist/web')) {
  const template = await readFile(resolve(root, 'index.html'), 'utf8');
  const origin = new URL(config.WEB_ORIGIN).origin;
  app.get('/robots.txt', async (_req, reply) =>
    reply
      .type('text/plain')
      .header('Cache-Control', 'public,max-age=3600')
      .send(
        'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /account\nDisallow: /settings\nDisallow: /play/\nDisallow: /profile/\nDisallow: /friends\nDisallow: /notifications\nDisallow: /reset-password\nDisallow: /verify-email\nSitemap: ' +
          origin +
          '/sitemap.xml\n',
      ),
  );
  app.get('/sitemap.xml', async (_req, reply) =>
    reply.type('application/xml').send(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        Object.keys(publicPages)
          .map((path) => '<url><loc>' + origin + path + '</loc></url>')
          .join('') +
        '</urlset>',
    ),
  );
  app.addHook('onRoute', (route) => {
    if (route.config && 'file' in route.config) route.config.rateLimit = false;
  });
  await app.register(staticFiles, {
    root,
    wildcard: false,
    index: false,
    dotfiles: 'deny',
    allowedPath: (path) => !path.split(/[\\/]/).some((part) => part.startsWith('_')),
    setHeaders(response, path) {
      response.header(
        'Cache-Control',
        path.endsWith('.html')
          ? 'no-store'
          : /[\\/]assets[\\/]/.test(path)
            ? 'public, max-age=31536000, immutable'
            : 'public, max-age=3600',
      );
    },
  });
  app.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?')[0];
    if (
      ['GET', 'HEAD'].includes(request.method) &&
      (path === '/' || request.headers.accept?.includes('text/html')) &&
      !/^\/(api|socket\.io|assets|fonts)(\/|$)/.test(path) &&
      !path.split('/').some((part) => part.startsWith('_')) &&
      !path.includes('.')
    ) {
      const { html, indexable } = pageHtml(template, path, origin);
      const known =
        !!publicPages[path] ||
        /^\/(login|register|forgot-password|reset-password|verify-email|account|settings|friends|notifications|privacy|shop\/(orders|manage))$/.test(
          path,
        ) ||
        /^\/(?:games\/poker|poker)(?:\/[a-f0-9]{24})?$/.test(path) ||
        /^\/(profile|join|play|learn)\/[a-zA-Z0-9_/-]+$/.test(path);
      return reply
        .code(known ? 200 : 404)
        .header('Cache-Control', 'no-store')
        .header('X-Robots-Tag', indexable ? 'index, follow' : 'noindex, nofollow')
        .type('text/html')
        .header('Content-Length', Buffer.byteLength(html))
        .send(request.method === 'HEAD' ? undefined : html);
    }
    return reply.code(404).send({ error: 'NOT_FOUND' });
  });
}
