import { Extension } from '@tiptap/core';
import { PluginKey, Plugin } from '@tiptap/pm/state';

export const TrailingNode = Extension.create({
  name: 'trailingNode',

  addProseMirrorPlugins() {
    const pluginKey = new PluginKey('trailingNode');

    return [
      new Plugin({
        key: pluginKey,
        appendTransaction: (transactions, __, state) => {
          // A click focuses the editor before the browser reports the new caret.
          // Changing the document at that moment resets the caret to the top, so
          // wait for the selection (or edit) that follows.
          if (transactions.every(tr => !tr.docChanged && tr.getMeta('focus'))) return null;

          const { doc, tr, schema } = state;
          const shouldInsert = pluginKey.getState(state);

          if (!shouldInsert) return null;

          const lastNode = doc.lastChild;
          if (!lastNode) return null;

          const endPos = doc.content.size;
          const type = schema.nodes.paragraph;
          if (!type) return null;

          tr.insert(endPos, type.create());
          // Without an edit this is editor-only structure, not a step to undo.
          if (!transactions.some(transaction => transaction.docChanged)) tr.setMeta('addToHistory', false);
          return tr;
        },
        state: {
          init: (_, state) => {
            const lastNode = state.doc.lastChild;
            return lastNode ? lastNode.type.name !== 'paragraph' : false;
          },
          apply: (tr, value) => {
            if (!tr.docChanged) return value;
            const lastNode = tr.doc.lastChild;
            return lastNode ? lastNode.type.name !== 'paragraph' : false;
          },
        },
      }),
    ];
  },
});
