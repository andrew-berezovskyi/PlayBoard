import 'dotenv/config';
import { spawn } from 'node:child_process';
import { phpCommand, catalogEnvironment } from './php-runtime.mjs';
if (process.env.NODE_ENV === 'production') throw new Error('Use the production container runtime');
const php = phpCommand();
const child = spawn(
  php.binary,
  [
    ...php.args,
    '-S',
    '127.0.0.1:3002',
    '-t',
    'apps/catalog-api/public',
    'apps/catalog-api/public/index.php',
  ],
  {
    env: catalogEnvironment(),
    stdio: 'inherit',
    windowsHide: true,
  },
);
child.on('error', () => {
  console.error('PHP unavailable. Install PHP 8.5 with pdo_pgsql or set PHP_BIN.');
  process.exitCode = 1;
});
child.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
