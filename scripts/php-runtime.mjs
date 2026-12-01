import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';

export function phpCommand() {
  const binary =
    process.env.PHP_BIN ||
    (process.platform === 'win32' && existsSync('.local/tools/php/php.exe')
      ? resolve('.local/tools/php/php.exe')
      : 'php');
  return {
    binary,
    args: [
      '-c',
      resolve('apps/catalog-api/php.ini'),
      ...(process.platform === 'win32'
        ? ['-d', `extension_dir=${dirname(binary)}/ext`, '-d', 'extension=pdo_pgsql']
        : []),
    ],
  };
}

export function catalogEnvironment(production = false) {
  const url =
    process.env.CATALOG_DATABASE_URL ||
    (production
      ? ''
      : process.env.DATABASE_URL ||
        'postgresql://postgres:local-development-only@127.0.0.1:54329/plyvra');
  if (!url) throw new Error('Configure CATALOG_DATABASE_URL for the catalog runtime');
  // PHP does not receive payment/email secrets or the main application's database credential.
  return Object.fromEntries(
    Object.entries({
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      HOME: process.env.HOME,
      XDG_CONFIG_HOME: '/tmp/caddy-config',
      XDG_DATA_HOME: '/tmp/caddy-data',
      NODE_ENV: production ? 'production' : process.env.NODE_ENV || 'development',
      CATALOG_DATABASE_URL: url,
      DATABASE_SSL_CA_FILE: process.env.DATABASE_SSL_CA_FILE,
    }).filter(([, value]) => value !== undefined),
  );
}
