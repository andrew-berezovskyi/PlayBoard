import { useEffect, useRef } from 'react';
import { createApp, h, shallowReactive } from 'vue';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../session';
import { useTranslation } from 'react-i18next';
import Shop from '../shop/Shop.vue';
import type { Language, Product } from '../../../../packages/shared/src/shop-catalog';

export default function ShopPage() {
  const host = useRef<HTMLDivElement>(null);
  const state = useRef<{ language: Language; signedIn: boolean } | null>(null);
  const navigate = useNavigate();
  const { user } = useSession();
  const signedIn = !!user;
  const { i18n } = useTranslation();
  const language = i18n.language === 'uk' ? 'uk' : 'en';

  useEffect(() => {
    if (!host.current) return;
    const props = shallowReactive({ language: 'uk' as Language, signedIn: false });
    const play = (game: NonNullable<Product['game']>) => void navigate('/games/' + game);
    const app = createApp({
      render: () =>
        h(Shop, {
          language: props.language,
          signedIn: props.signedIn,
          go: (path: string) => void navigate(path),
          play,
        }),
    });
    state.current = props;
    app.mount(host.current);
    return () => {
      app.unmount();
      state.current = null;
    };
  }, [navigate]);

  useEffect(() => {
    if (state.current) Object.assign(state.current, { language, signedIn });
  }, [language, signedIn, navigate]);

  return <div ref={host} />;
}
