// Junta main + API en un solo archivo, copia la web compilada a dist/.
import { build } from 'esbuild';
import { execSync } from 'node:child_process';
import { cpSync } from 'node:fs';

execSync('npm run build -w @glowpilot/web', { stdio: 'inherit' });
await build({
  entryPoints: ['main.ts'], outfile: 'dist/main.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node24',
  external: ['electron', 'node:sqlite'],
  // dependencias CJS (fastify, nodemailer...) que hacen require() dentro del bundle ESM
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
});
cpSync('../web/dist', 'dist/web', { recursive: true });
