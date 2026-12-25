import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import domino from '@mixmark-io/domino';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const url = path => new URL(path, import.meta.url);
const read = path => readFileSync(url(path), 'utf8');
function load(path, overrides = {}) {
  const compiled = ts.transpileModule(read(path), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  const context = { exports: {}, URL, require: name => name in overrides ? overrides[name] : require(name) };
  vm.runInNewContext(compiled, context, { filename: path });
  return context.exports;
}
const locale = load('../src/lib/locale-paths.ts');
const info = load('../src/lib/site-info.ts');
const link = { 'next/link': 'a', '@/lib/locale-paths': locale, '@/lib/site-info': info, '../guides/guides.css': {} };
const footer = load('../src/components/growth/site-footer.tsx', link);
const shells = {
  '@/components/growth/site-page-shell': load('../src/components/growth/site-page-shell.tsx', { ...link, './site-footer': footer }),
  '@/components/growth/english-tool-shell': load('../src/components/growth/english-tool-shell.tsx', { ...link, './site-footer': footer }),
};
const render = path => domino.createDocument(renderToStaticMarkup(load(path, { ...link, ...shells }).default()));
const pages = Object.fromEntries(['about', 'contact', 'privacy'].flatMap(name => [
  [`/${name}`, render(`../src/app/(ko)/${name}/page.tsx`)], [`/en/${name}`, render(`../src/app/en/${name}/page.tsx`)],
]));
const all = (node, selector) => Array.from(node.querySelectorAll(selector));
const hrefs = node => all(node, 'a').map(a => a.getAttribute('href'));

test('site pages have one title, the shared footer links and a working counterpart in the other language', () => {
  for (const [path, page] of Object.entries(pages)) {
    assert.equal(page.querySelectorAll('h1').length, 1, path);
    const en = path.startsWith('/en');
    const expected = Object.values(locale.sitePaths).map(paths => en ? paths.en : paths.ko).sort();
    assert.deepEqual(hrefs(page.querySelector('footer nav')).sort(), expected, path);
    const other = page.querySelector(en ? 'a[hreflang="ko"]' : 'a[hreflang="en"]').getAttribute('href');
    assert.equal(other, en ? path.slice(3) : `/en${path}`);
  }
});

test('every internal link on the site pages leads to a page that exists', () => {
  for (const [path, page] of Object.entries(pages)) for (const href of hrefs(page).filter(value => value.startsWith('/'))) {
    const route = href.split('#')[0];
    const guide = /^\/guides\/([\w-]+)$/.exec(route);
    if (guide) { assert.match(read('../src/lib/guides.ts'), new RegExp(`slug: '${guide[1]}'`)); continue; }
    const file = route.startsWith('/en') ? `../src/app${route}/page.tsx` : `../src/app/(ko)${route === '/' ? '' : route}/page.tsx`;
    assert.ok(existsSync(url(file)), `${path} -> ${href}`);
  }
});

test('operator facts come from one file, match the maker card in the editor and leave no unfinished marker', () => {
  const { operator, contactEmail, privacyEffectiveDate, analyticsRetention } = info.siteInfo;
  for (const [path, page] of Object.entries(pages)) {
    const language = path.startsWith('/en') ? 'en' : 'ko';
    const text = page.body.textContent;
    assert.doesNotMatch(text, /확인 필요|to be confirmed|\bTBD\b|\bundefined\b/i, path);
    assert.ok(text.includes(operator[language]), path);
    const mail = hrefs(page).filter(href => href.startsWith('mailto:'));
    assert.deepEqual(mail, path.endsWith('/about') ? [] : [`mailto:${contactEmail[language]}`], path);
    if (path.endsWith('/privacy')) {
      assert.ok(text.includes(privacyEffectiveDate[language]), path);
      assert.ok(text.includes(analyticsRetention[language]), path);
    }
  }
  const sidebar = read('../src/components/layout/sidebar.tsx');
  assert.ok(sidebar.includes(`>${operator.ko}</p>`));
  assert.ok(sidebar.includes(`mailto:${contactEmail.ko}`));
  assert.equal(contactEmail.en, contactEmail.ko);
  // Both languages must state the same day.
  const [, year, month, day] = /^(\d{4})년 (\d{1,2})월 (\d{1,2})일$/.exec(privacyEffectiveDate.ko);
  const english = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, day));
  assert.equal(privacyEffectiveDate.en, english);
});

test('the privacy policy names each outside service in use and links the Google choices', () => {
  for (const path of ['/privacy', '/en/privacy']) {
    const page = pages[path];
    const services = all(page, 'tbody th').map(cell => cell.textContent);
    assert.deepEqual(services, ['Vercel', 'Google Analytics', path === '/privacy' ? 'Google 애드센스' : 'Google AdSense', 'jsDelivr']);
    const links = hrefs(page).join('\n');
    for (const target of ['policies.google.com/technologies/partner-sites', 'adssettings.google.com', 'optout.aboutads.info', 'tools.google.com/dlpage/gaoptout']) {
      assert.ok(links.includes(target), `${path}: ${target}`);
    }
  }
  // The table follows the code: these are the only outside hosts the layouts and their scripts name.
  const own = ['www.mdview.kr', 'schema.org'];
  const hosts = file => [...new Set(Array.from(read(file).matchAll(/https?:\/\/([\w.-]+)/g), match => match[1]))].filter(host => !own.includes(host));
  assert.deepEqual(hosts('../src/app/(ko)/layout.tsx'), ['cdn.jsdelivr.net']);
  assert.deepEqual(hosts('../src/app/(ko-guide)/layout.tsx'), []);
  assert.deepEqual(hosts('../src/app/en/layout.tsx'), []);
  assert.deepEqual(hosts('../src/lib/analytics-bootstrap.ts'), ['www.googletagmanager.com']);
  assert.deepEqual(hosts('../src/components/growth/adsense-script.tsx'), ['pagead2.googlesyndication.com']);
});

test('guides, every Korean tool, English pages and the editor all lead to the site pages', () => {
  const tools = readdirSync(url('../src/app/(ko)/tools'), { withFileTypes: true }).filter(entry => entry.isDirectory());
  assert.ok(tools.length >= 33);
  for (const file of ['page.tsx', ...tools.map(entry => `${entry.name}/page.tsx`)]) {
    assert.match(read(`../src/app/(ko)/tools/${file}`), /<\/main>\s*<SiteFooter locale="ko" \/>/, file);
  }
  assert.match(read('../src/app/(ko)/guides/layout.tsx'), /<SiteInfoLinks locale="ko"/);
  assert.match(read('../src/components/growth/welcome-panel.tsx'), /<SiteInfoLinks locale="ko"/);
  // The sidebar is visible beside an open document, so its links must not replace the editor.
  assert.match(read('../src/components/layout/sidebar.tsx'), /<SiteInfoLinks locale="ko" newTab/);
  const editorLinks = all(domino.createDocument(renderToStaticMarkup(footer.SiteInfoLinks({ locale: 'ko', newTab: true }))), 'a');
  assert.equal(editorLinks.length, 3);
  for (const anchor of editorLinks) assert.equal(anchor.getAttribute('target'), '_blank');
  for (const name of readdirSync(url('../src/app/en/tools'))) {
    assert.match(read(`../src/app/en/tools/${name}/page.tsx`), /<EnglishToolShell/, name);
  }
});
