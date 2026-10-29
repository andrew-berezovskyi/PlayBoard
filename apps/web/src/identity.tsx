import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { countryCodes } from '../../../packages/shared/src/countries';
export function regionName(country: string, language: string) {
  return new Intl.DisplayNames([language], { type: 'region' }).of(country) ?? country;
}
export function RegionFlag({ country }: { country?: string | null }) {
  const { i18n } = useTranslation();
  if (!country || !countryCodes.includes(country)) return null;
  const name = regionName(country, i18n.language);
  const index = countryCodes.indexOf(country);
  return (
    <span
      role="img"
      aria-label={name}
      title={name}
      className="region-flag"
      style={{
        backgroundImage: 'url(/country-flags.png)',
        backgroundSize: '384px 288px',
        backgroundPosition: `-${(index % 16) * 24}px -${Math.floor(index / 16) * 18}px`,
      }}
    />
  );
}
export function PlayerAvatar({ name, url }: { name: string; url?: string | null }) {
  const [failed, setFailed] = useState(false);
  return url && !failed ? (
    <img
      className="uploaded-avatar"
      src={url}
      width="256"
      height="256"
      alt=""
      decoding="async"
      onError={() => setFailed(true)}
    />
  ) : (
    <>{name.slice(0, 1).toUpperCase()}</>
  );
}
