import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url));
const manifest = JSON.parse(read('../public/manifest.json'));

function pngSize(path) {
  const png = read(path);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

test('the web app manifest supplies real 192 and 512 pixel icons and retains the iOS icon', () => {
  assert.deepEqual(manifest.icons.map(icon => {
    assert.equal(icon.type, 'image/png');
    assert.match(icon.src, /^\/app-icons\/mdview-\d+\.png$/);
    const size = pngSize('../public' + icon.src);
    assert.equal(icon.sizes, size.join('x'));
    return size;
  }), [[192, 192], [512, 512]]);
  assert.deepEqual(pngSize('../public/apple-touch-icon.png'), [180, 180]);
});

test('the existing app launch stays at home and shortcuts target static same-origin tools', () => {
  assert.equal(manifest.start_url, '/');
  assert.ok(!manifest.id || manifest.id === '/');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.shortcuts.map(shortcut => shortcut.url), [
    '/tools', '/tools/mixed-batch-to-markdown',
  ]);
  for (const { name, url } of manifest.shortcuts) {
    assert.ok(name.trim());
    assert.ok(read('../src/app/(ko)' + url + '/page.tsx').length > 0);
  }
});

test('the English app opens the English catalog without changing the existing app identity', () => {
  const en = JSON.parse(read('../public/manifest-en.webmanifest'));
  assert.equal(en.lang, 'en');
  assert.equal(en.id, '/en');
  assert.notEqual(en.id, manifest.id ?? manifest.start_url);
  assert.equal(en.start_url, '/en');
  assert.equal(en.scope, '/en');
  assert.equal(en.display, 'standalone');
  assert.deepEqual(en.icons, manifest.icons);
  assert.match(read('../src/app/en/layout.tsx').toString(), /manifest: '\/manifest-en\.webmanifest'/);
  assert.match(read('../src/app/(ko)/layout.tsx').toString(), /rel="manifest" href="\/manifest\.json"/);
  assert.deepEqual(en.shortcuts.map(shortcut => shortcut.url), [
    '/en/tools/pdf-to-markdown', '/en/tools/hwp-batch-to-docx',
  ]);
  for (const { name, url } of en.shortcuts) {
    assert.ok(name.trim());
    assert.ok(url.startsWith(en.scope + '/'));
    assert.ok(read('../src/app' + url + '/page.tsx').length > 0);
  }
});

test('editor web app only associates Markdown and opens an isolated client; English tools stay separate', () => {
  assert.deepEqual(manifest.file_handlers, [{action: '/?open=markdown-file', accept: {'text/markdown': ['.md','.markdown']}}]);
  assert.equal(manifest.launch_handler.client_mode, 'navigate-new');
  const en = JSON.parse(read('../public/manifest-en.webmanifest'));
  assert.equal(en.file_handlers, undefined);
});
