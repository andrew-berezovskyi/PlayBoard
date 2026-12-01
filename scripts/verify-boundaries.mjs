import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
let checked = 0;
async function inspect(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['server', '.git', '.local'].includes(entry.name))
        throw Error('Private directory in browser output');
      await inspect(file);
      continue;
    }
    if (/^(\.env|.*\.(?:map|pem|key|p12|dump|php|ini))$/i.test(entry.name))
      throw Error('Private/source-map file in browser output');
    if (/\.(?:js|html)$/.test(entry.name)) {
      const source = await readFile(file, 'utf8');
      for (const marker of [
        'DATABASE_URL',
        'BREVO_API_KEY',
        'CATALOG_DATABASE_URL',
        'LIQPAY_PRIVATE_KEY',
        'NOVA_POSHTA_API_KEY',
        'SMTP_PASSWORD',
        'password_hash',
        'auth_throttle',
        'pg_advisory_xact_lock',
      ])
        if (source.includes(marker)) throw Error(`Server-only marker in browser output: ${marker}`);
      checked++;
    }
  }
}
await inspect('dist/web');
console.log(
  `Browser/server boundary verified across ${checked} HTML/JavaScript assets; no source maps or server credential markers.`,
);
