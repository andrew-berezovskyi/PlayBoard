import { it, expect } from 'vitest';
import { pageHtml } from '../apps/server/src/public-html';
import { publicPages } from '../packages/shared/src/public-pages';
const template =
  '<!doctype html><html lang="uk"><head><title>Old title</title><meta name="description" content="old" /></head><body><div id="root"></div><script src="/assets/client.js"></script></body></html>';
it('exposes real public HTML, navigation and route-specific metadata before JavaScript', () => {
  for (const path of Object.keys(publicPages)) {
    const { html, indexable } = pageHtml(template, path, 'https://playboard.example');
    expect(indexable).toBe(true);
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain(`href="https://playboard.example${path}"`);
    expect(html).toContain('property="og:image"');
    expect(html).toContain('schema.org/WebSite');
    expect(html).toContain('href="/"');
    expect(html).toContain('/assets/client.js');
    expect(html).not.toContain('old');
  }
});
it('keeps private routes out of search results and escapes hostile URL strings', () => {
  const { html, indexable } = pageHtml(template, '/account', 'https://playboard.example');
  expect(indexable).toBe(false);
  expect(html).toContain('noindex, nofollow');
  expect(html).not.toContain('<h1>');
  expect(
    pageHtml(template, '/x" onload="alert(1)', 'https://playboard.example').html,
  ).not.toContain(' onload="');
});
