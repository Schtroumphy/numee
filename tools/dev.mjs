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

console.log('Base prête. Lancement des applications (scripts « dev » des espaces de travail)…');
const dev = run('pnpm', ['-r', '--parallel', '--if-present', 'dev']);
if (dev === 0) {
  console.log(
    'Aucune application ne définit de script « dev » pour le moment : seule la base tourne.',
  );
}
process.exit(dev);
