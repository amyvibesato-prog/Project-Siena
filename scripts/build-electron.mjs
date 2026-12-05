import * as esbuild from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'dist-electron');

const commonConfig = {
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: false,
  external: ['electron', 'electron-updater'],
};

await esbuild.build({
  ...commonConfig,
  entryPoints: [path.join(rootDir, 'electron', 'main.ts')],
  outfile: path.join(outDir, 'main.cjs'),
});

await esbuild.build({
  ...commonConfig,
  entryPoints: [path.join(rootDir, 'electron', 'preload.ts')],
  outfile: path.join(outDir, 'preload.cjs'),
});

console.log('Electron build complete -> dist-electron/{main.cjs,preload.cjs}');
