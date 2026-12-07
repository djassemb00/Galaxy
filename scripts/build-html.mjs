import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const output = path.join(root, 'Madar.html');
const index = readFileSync(path.join(dist, 'index.html'), 'utf8');

function dataUrl(relativePath, mime) {
  // Only files from the freshly built dist/ tree are allowed; never fetch remote assets.
  assert.match(relativePath, /^\/(?:assets|models|audio)\/[\w.-]+$/);
  return `data:${mime};base64,${readFileSync(path.join(dist, relativePath.slice(1))).toString('base64')}`;
}

function oneTag(pattern, description) {
  const matches = [...index.matchAll(pattern)];
  assert.equal(matches.length, 1, `Expected exactly one ${description} in dist/index.html`);
  return matches[0];
}

const script = oneTag(/<script\b[^>]*\bsrc="(\/assets\/[^" ]+\.js)"[^>]*><\/script>/g, 'application script');
const stylesheet = oneTag(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="(\/assets\/[^" ]+\.css)"[^>]*>/g, 'application stylesheet');
const icon = oneTag(/<link\b[^>]*\brel="icon"[^>]*\bhref="(\/icon\.png)"[^>]*>/g, 'icon');
const js = readFileSync(path.join(dist, script[1].slice(1)), 'utf8');
let css = readFileSync(path.join(dist, stylesheet[1].slice(1)), 'utf8');
assert.ok(!/<\/script/i.test(js), 'JS contains an unsafe inline script terminator');
assert.ok(!/<\/style/i.test(css), 'CSS contains an unsafe inline style terminator');
assert.ok(!/\bimport\s*\(/.test(js), 'Split JavaScript chunks need to be inlined before exporting HTML');

let fonts = 0;
css = css.replace(/url\(([^)]+)\)/g, (full, value) => {
  const url = value.trim().replace(/^["']|["']$/g, '');
  if (url.startsWith('data:') || url.startsWith('#')) return full;
  assert.match(url, /^\/assets\/[\w.-]+\.woff2?$/, `Unsupported CSS resource: ${url}`);
  fonts++;
  return `url("${dataUrl(url, url.endsWith('.woff2') ? 'font/woff2' : 'font/woff')}")`;
});
assert.ok(fonts > 0, 'No fonts were embedded');

const modelSource = readFileSync(path.join(root, 'src/game/assets.ts'), 'utf8');
const modelList = modelSource.match(/export const MODEL_IDS\s*=\s*\[([\s\S]*?)\]\s*as const;/)?.[1];
assert.ok(modelList, 'Cannot determine the required model list');
const requiredModels = [...modelList.matchAll(/'([\w-]+)'/g)].map(match => `${match[1]}.glb`).sort();

const embedded = Object.create(null);
for (const [directory, extension, mime, signature] of [
  ['models', '.glb', 'model/gltf-binary', 'glTF'],
  ['audio', '.ogg', 'audio/ogg', 'OggS'],
]) {
  const files = readdirSync(path.join(dist, directory)).filter(name => name.endsWith(extension)).sort();
  assert.ok(files.length > 0, `No ${directory} were bundled`);
  if (directory === 'models') assert.deepEqual(files, requiredModels, 'The HTML build is missing a required model');
  for (const name of files) {
    const url = `/${directory}/${name}`;
    const buffer = readFileSync(path.join(dist, directory, name));
    assert.equal(buffer.toString('ascii', 0, 4), signature, `Invalid ${url}`);
    embedded[url] = dataUrl(url, mime);
  }
  console.log(`Embedded ${files.length} ${directory}`);
}
assert.ok(embedded['/models/explorer-m.glb'] && embedded['/models/explorer-f.glb']);

const page = index
  // Replacement callbacks keep $&, $' and other JS/CSS text literal, rather than interpreting it.
  .replace(script[0], () => `<script>globalThis.__MADAR_EMBEDDED_ASSETS__ = Object.freeze(${JSON.stringify(embedded)});</script>\n    <script type="module">${js}</script>`)
  .replace(stylesheet[0], () => `<style>${css}</style>`)
  .replace(icon[0], () => `<link rel="icon" type="image/png" href="data:image/png;base64,${readFileSync(path.join(dist, 'icon.png')).toString('base64')}">`)
  .replace('<!doctype html>', '<!doctype html>\n<!-- MADAR: self-contained, offline HTML build. Regenerate with npm run build:html. -->');
const remainingLink = page.match(/(?:src|href)="\/(?:assets|models|audio|icon)/);
assert.ok(!remainingLink, `An external asset link remains: ${remainingLink?.[0]} at ${remainingLink?.index}`);
writeFileSync(output, page);
console.log(`Wrote ${output} (${(Buffer.byteLength(page) / 1024 / 1024).toFixed(1)} MiB)`);
