/**
 * Guide articles are the only pages with ad code. A separate root layout makes Next.js load a new
 * document whenever someone enters or leaves an article, so a running ad script can never stay
 * behind on the editor, the tools or any other page. Keep other pages out of this group.
 */
export { default, metadata, viewport } from '../(ko)/layout';
