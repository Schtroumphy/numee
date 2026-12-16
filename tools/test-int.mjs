import { requireDocker, run } from './lib/docker.mjs';
import { requireEnvFile } from './lib/env.mjs';

requireEnvFile();
requireDocker();

console.log('Démarrage de la base de données (db)…');
const up = run('docker', ['compose', 'up', '-d', '--wait', 'db']);
if (up !== 0) {
  console.error(
    'Échec du démarrage de la base. Si le port est occupé, changez POSTGRES_PORT dans .env.',
  );
  process.exit(up);
}

for (const pkg of ['@numee/db', '@numee/api']) {
  const code = run('pnpm', ['--filter', pkg, 'test:int']);
  if (code !== 0) process.exit(code);
}
