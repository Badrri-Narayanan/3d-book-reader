// Runs the desktop app against the Vite dev server, so the renderer has hot reload.
// Usage: npm run desktop:dev  (the shell in electron/ is compiled first; restart to pick up changes to it)
import { spawn } from 'node:child_process';
import electron from 'electron';
import { createServer } from 'vite';

const server = await createServer();
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('The Vite dev server did not report a local URL.');

const shell = spawn(electron, ['.', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, BOOKSCAPE_DEV_URL: url } });
shell.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
