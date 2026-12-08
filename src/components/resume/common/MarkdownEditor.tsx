import dynamic from 'next/dynamic';

// The Markdown editor (EasyMDE, CodeMirror) and its CSS load only when an admin starts editing.
export const MarkdownEditor = dynamic(() => import('./MarkdownEditorImpl'), { ssr: false });
