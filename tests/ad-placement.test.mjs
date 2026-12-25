import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const src = new URL('../src/', import.meta.url);
const files = readdirSync(src, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile() && /\.(tsx?|css)$/.test(entry.name))
  .map(entry => `${entry.parentPath}/${entry.name}`.replaceAll('//', '/').split('/src/').slice(1).join('/src/'));
const read = file => readFileSync(new URL(file.replaceAll('[', '%5B').replaceAll(']', '%5D'), src), 'utf8');
function load(file, overrides = {}) {
  const compiled = ts.transpileModule(read(file), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  const context = { exports: {}, URL, require: name => name in overrides ? overrides[name] : require(name) };
  vm.runInNewContext(compiled, context, { filename: file });
  return context.exports;
}
const article = 'app/(ko-guide)/guides/[slug]/page.tsx';
const component = 'components/growth/adsense-script.tsx';

test('only the guide article page uses the ad script, and its root layout holds nothing else', () => {
  assert.ok(files.length > 200);
  assert.deepEqual(files.filter(file => /googlesyndication|adsbygoogle/.test(read(file))), [component]);
  assert.deepEqual(files.filter(file => file !== component && /AdsenseScript|adsense-script/.test(read(file))
    && !/^\/\*\*/.test(read(file))), [article]);
  assert.deepEqual(files.filter(file => file.startsWith('app/(ko-guide)/')).sort(),
    ['app/(ko-guide)/guides/[slug]/page.tsx', 'app/(ko-guide)/guides/layout.tsx', 'app/(ko-guide)/layout.tsx']);
  // Its own root layout is what forces a new document on every way in and out.
  assert.match(read('app/(ko-guide)/layout.tsx'), /export \{ default, metadata, viewport \} from '\.\.\/\(ko\)\/layout';/);
});

test('each guide article carries the exact script once and opens other guides as new documents', async () => {
  const guides = load('lib/guides.ts');
  const Link = ({ children, prefetch, ...props }) => require('react').createElement('a', { ...props, 'data-next-link': String(prefetch ?? '') }, children);
  const page = load(article, {
    'next/link': Link, '@/lib/guides': guides, 'next/navigation': { notFound() { throw new Error('not found'); } },
    '@/components/growth/adsense-script': load(component),
    '@/app/(ko)/guides/pdf-guide-example': { PdfGuideExample: 'figure' }, '@/app/(ko)/guides/hwpx-guide-example': { HwpxGuideExample: 'figure' },
  });
  assert.equal(guides.guides.length, 9);
  for (const { slug } of guides.guides) {
    const html = renderToStaticMarkup(await page.default({ params: Promise.resolve({ slug }) }));
    const scripts = html.match(/<script\b[^>]*googlesyndication[^>]*>/g) ?? [];
    assert.equal(scripts.length, 1, slug);
    assert.match(scripts[0], /src="https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-5006269656255106"/);
    assert.match(scripts[0], / async=""/);
    assert.match(scripts[0], / crossorigin="anonymous"/i);
    assert.doesNotMatch(html, /<ins\b|adsbygoogle\.push/);
    const toGuides = (html.match(/<a\b[^>]*href="\/guides\/[^"]+"[^>]*>/g) ?? []);
    assert.ok(toGuides.length > 0, slug);
    for (const anchor of toGuides) assert.doesNotMatch(anchor, /data-next-link/, `${slug}: ${anchor}`);
  }
});

test('the ads.txt seller, the account meta tag and the script name the same publisher', () => {
  const id = /ca-(pub-\d+)/.exec(read(component))[1];
  assert.match(readFileSync(new URL('../public/ads.txt', import.meta.url), 'utf8'), new RegExp(`google\\.com, ${id}, DIRECT`));
  assert.match(read('app/(ko)/layout.tsx'), new RegExp(`name="google-adsense-account" content="ca-${id}"`));
});
