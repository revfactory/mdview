import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const home = readFileSync(new URL('../src/components/growth/english-home-markdown-preview.tsx', import.meta.url), 'utf8');
const viewer = readFileSync(new URL('../src/components/growth/markdown-print-converter.tsx', import.meta.url), 'utf8');

test('English home opens its native picker on an explicit action and then expands preview only for a chosen file', () => {
  assert.match(home, /data-en-home-open-md[\s\S]{0,180}onClick=\{\(\) => picker\.current\?\.click\(\)\}/);
  assert.match(home, /const file = event\.currentTarget\.files\?\.\[0\];\s*event\.currentTarget\.value = '';\s*if \(!file \|\| !details\.current\) return;/);
  assert.match(home, /setQuickFile\(file\);\s*details\.current\.open = true;\s*loadPreview\(\)/);
  assert.match(home, /initialPreviewFile=\{quickFile\}/);
  assert.match(home, /void import\('\.\/markdown-print-converter'\)/);
});

test('quick file selection is preview-only and reuses the existing file and generation checks', () => {
  assert.match(viewer, /const previewInitialFile = useEffectEvent\(\(file: File\) => \{\s*if \(viewer\) void readFile\(file\);/);
  assert.match(viewer, /if \(initialPreviewFile\) previewInitialFile\(initialPreviewFile\);\s*\}, \[initialPreviewFile\]\)/);
  assert.doesNotMatch(home, /indexedDB|localStorage|saveMarkdownBatch|window\.print|analytics|fetch\(/);
});
