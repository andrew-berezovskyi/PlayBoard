import { publicPages } from '../../../packages/shared/src/public-pages';
export function updateMetadata(path: string, language: string) {
  const page = publicPages[path];
  const set = (selector: string, attribute: string, value: string, tag = 'meta') => {
    let node = document.querySelector<HTMLElement>(selector);
    if (!node) {
      node = document.createElement(tag);
      const match = selector.match(/\[(name|property|rel)="([^"]+)"\]/);
      if (match) node.setAttribute(match[1], match[2]);
      document.head.append(node);
    }
    node.setAttribute(attribute, value);
  };
  const description = page
    ? language === 'uk'
      ? page.description
      : path === '/shop'
        ? 'Explore Playboard game sets, boards and accessories in the demo shop.'
        : 'Play Chess, Checkers and Wayline on Playboard. Challenge a friend, play a bot, learn with interactive lessons and save your favourite games.'
    : language === 'uk'
      ? 'Особистий простір гравця Playboard.'
      : 'Your personal Playboard space.';
  set('meta[name="description"]', 'content', description);
  set('meta[name="robots"]', 'content', page ? 'index, follow' : 'noindex, nofollow');
  set('link[rel="canonical"]', 'href', location.origin + path, 'link');
  set('meta[property="og:url"]', 'content', location.origin + path);
  set('meta[property="og:title"]', 'content', document.title);
  set('meta[property="og:description"]', 'content', description);
}
