// Build the browser half of dsh-heap-meter into lib/client.js.
// The host half (lib/index.js) is plain ESM with only node built-ins and needs no build.
// esbuild is a devDependency (run `npm install` first).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
function loadEsbuild() {
  const local = path.join(root, 'node_modules', 'esbuild');
  if (fs.existsSync(local)) return require(local);
  return require('esbuild');
}
const esbuild = loadEsbuild();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''));
const outDir = path.join(root, 'lib');
fs.mkdirSync(outDir, { recursive: true });

const result = await esbuild.build({
  entryPoints: [path.join(root, 'src/client/index.jsx')],
  bundle: true,
  write: false,
  format: 'cjs',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'none',
  charset: 'utf8',
  logLevel: 'warning',
  outfile: path.join(outDir, 'client.js'),
});
const code = result.outputFiles[0].text;
const wrapped = [
  `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => { var module = { exports: {} }; var exports = module.exports;`,
  code,
  'return module.exports; } });',
  '',
].join('\n');
fs.writeFileSync(path.join(outDir, 'client.js'), wrapped);
console.log(`built lib/client.js (${(Buffer.byteLength(wrapped) / 1024).toFixed(1)} KB)`);
