import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const root = process.cwd();

function run(cmd, args, env = {}) {
  return spawn(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, ...env },
  });
}

async function main() {
  // Build electron first
  const buildProc = run('node', ['scripts/build-electron.mjs']);
  await new Promise((resolve, reject) => {
    buildProc.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`Build exited ${code}`))));
  });

  const viteProc = run('npx', ['vite']);

  // Wait briefly for Vite server
  await new Promise((r) => setTimeout(r, 2500));

  const electronBin = path.join(root, 'node_modules', '.bin', 'electron.cmd');
  const target = fs.existsSync(electronBin) ? electronBin : 'npx electron';
  const electronProc = run(target, ['.'], { VITE_DEV_SERVER_URL: 'http://localhost:5173' });

  electronProc.on('exit', () => {
    viteProc.kill();
    process.exit(0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
