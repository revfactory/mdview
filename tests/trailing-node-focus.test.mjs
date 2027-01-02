import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { history, undo } from '@tiptap/pm/history';
import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(read('../src/extensions/trailing-node.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const exports = {};
vm.runInNewContext(outputText, { exports, require });
const plugins = exports.TrailingNode.config.addProseMirrorPlugins.call({});

const schema = new Schema({ nodes: {
  doc: { content: 'block+' }, text: {},
  paragraph: { group: 'block', content: 'text*' },
  blockquote: { group: 'block', content: 'paragraph+' },
} });
const paragraph = text => schema.node('paragraph', null, text ? [schema.text(text)] : []);
const quoteAtEnd = () => EditorState.create({
  doc: schema.node('doc', null, [paragraph('제목'), schema.node('blockquote', null, [paragraph('인용')])]),
  plugins: [...plugins, history()],
});
const focus = state => state.apply(state.tr.setMeta('focus', { event: {} }).setMeta('addToHistory', false));
const click = (state, pos) => state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)));
const lastType = state => state.doc.lastChild.type.name;

test('focusing leaves the document alone so the first click keeps its caret', () => {
  const opened = quoteAtEnd();
  const focused = focus(opened);
  assert.ok(focused.doc.eq(opened.doc));
  const clicked = click(focused, 8);
  assert.equal(clicked.selection.from, 8);
  assert.equal(clicked.selection.$from.parent.textContent, '인용');
  // The paragraph below the last block is still offered once the caret is known.
  assert.equal(lastType(clicked), 'paragraph');
});

test('the added paragraph is not an undo step of its own', () => {
  const clicked = click(focus(quoteAtEnd()), 8);
  assert.equal(undo(clicked), false);
  const typed = clicked.apply(clicked.tr.insertText('추가', 8));
  let undone;
  assert.equal(undo(typed, tr => { undone = typed.apply(tr); }), true);
  assert.ok(undone.doc.eq(clicked.doc));
});

test('an edit that removes the last paragraph still gets a new one in the same step', () => {
  const clicked = click(focus(quoteAtEnd()), 8);
  const end = clicked.doc.content.size;
  const removed = clicked.apply(clicked.tr.delete(end - 2, end));
  assert.equal(lastType(removed), 'paragraph');
  assert.ok(removed.doc.eq(clicked.doc));
});

test('the bundled trailing node, which edits on focus, stays disabled', () => {
  assert.match(read('../src/components/features/editor/editor.tsx'), /StarterKit\.configure\(\{[^]*?trailingNode: false,[^]*?\}\),\s*Table\.configure/);
});
