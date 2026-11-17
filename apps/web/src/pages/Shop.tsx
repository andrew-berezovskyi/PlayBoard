import { useEffect, useRef } from 'react';
import { createApp, h, shallowReactive } from 'vue';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Shop from '../shop/Shop.vue';
import type { Language, Product } from '../shop/catalog';

export default function ShopPage() {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ language: Language } | null>(null);
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const language = i18n.language === 'uk' ? 'uk' : 'en';

  useEffect(() => {
    if (!host.current) return;
    const props = shallowReactive({ language: 'uk' as Language });
    const play = (game: NonNullable<Product['game']>) => void navigate('/games/' + game);
    const app = createApp({ render: () => h(Shop, { language: props.language, play }) });
    state.current = props;
    app.mount(host.current);
    return () => {
      app.unmount();
      state.current = null;
    };
  }, [navigate]);

  useEffect(() => {
    if (state.current) state.current.language = language;
  }, [language, navigate]);

  return <div ref={host} />;
}
