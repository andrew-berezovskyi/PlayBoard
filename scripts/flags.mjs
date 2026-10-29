// Bundle licensed ISO-region flags into one small local atlas; never contact a flag CDN.
import fs from 'node:fs/promises';
import sharp from 'sharp';
const countries = JSON.parse(await fs.readFile('node_modules/flag-icons/country.json', 'utf8'))
  .filter((c) => c.iso)
  .sort((a, b) => a.code.localeCompare(b.code, 'en'));
const input = await Promise.all(
  countries.map(async (c, index) => ({
    input: await sharp(`node_modules/flag-icons/${c.flag_4x3}`).resize(64, 48).png().toBuffer(),
    left: (index % 16) * 64,
    top: Math.floor(index / 16) * 48,
  })),
);
await sharp({
  create: {
    width: 1024,
    height: Math.ceil(countries.length / 16) * 48,
    channels: 4,
    background: '#0000',
  },
})
  .composite(input)
  .png({ palette: true, quality: 100 })
  .toFile('apps/web/public/country-flags.png');
await fs.writeFile(
  'packages/shared/src/countries.ts',
  `// ISO regions; flag-icons (MIT), country.json. No geolocation is inferred.\nexport const countryCodes: readonly string[] = ${JSON.stringify(countries.map((c) => c.code.toUpperCase()))};\n`,
);
await fs.copyFile('node_modules/flag-icons/LICENSE', 'docs/licenses/FLAG_ICONS.txt');
