import { publicPages } from '../../../packages/shared/src/public-pages';
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export function pageHtml(template: string, path: string, origin: string) {
  const page = publicPages[path],
    indexable = !!page;
  const title = page?.title ?? 'Playboard',
    description = page?.description ?? 'Особистий простір гравця Playboard.';
  let html = template
    .replace(/<title>[^<]*<\/title>/, '')
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, '');
  const metadata = `<title>${escape(title)}</title><meta name="description" content="${escape(description)}"><meta name="robots" content="${indexable ? 'index, follow' : 'noindex, nofollow'}"><link rel="canonical" href="${escape(origin + path)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Playboard"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${escape(origin + path)}"><meta property="og:image" content="${escape(origin)}/social-preview.png"><meta name="twitter:card" content="summary_large_image">`;
  html = html.includes('</head>') ? html.replace('</head>', metadata + '</head>') : html + metadata;
  if (page) {
    const links = Object.entries(publicPages)
      .filter(([url]) => url !== path)
      .map(([url, p]) => `<a href="${url}">${escape(p.title.replace(' — Playboard', ''))}</a>`)
      .join(' ');
    const content = `<main class="initial-public-page" itemscope itemtype="https://schema.org/WebSite"><a href="/" itemprop="url"><span itemprop="name">Playboard</span></a><h1>${escape(page.title)}</h1><p itemprop="description">${escape(page.description)}</p><p>Одна платформа для трьох стратегічних ігор. Ходи перевіряє сервер, а партію можна продовжити після перепідключення. Почни як гість або створи акаунт для рейтингу, навчального прогресу та збережених повторів.</p><nav aria-label="Ігри та навчання">${links}</nav><p>Шахи та шашки використовують дошку 8×8; Wayline пропонує компактне поле 5×5 та картки руху. Для кожної гри є інтерактивне навчання. На комп’ютері та телефоні доступні приватні запрошення, тренування й особисте оформлення інтерфейсу.</p><noscript>Для інтерактивної гри увімкни JavaScript у браузері.</noscript></main>`;
    html = html.replace('<div id="root"></div>', `<div id="root">${content}</div>`);
  }
  return { html, indexable };
}
