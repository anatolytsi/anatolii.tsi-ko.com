import dynamic from 'next/dynamic';

// The Markdown editor (EasyMDE, CodeMirror) and its CSS load only when an admin starts editing.
export const MarkdownEditor = dynamic(() => import('./MarkdownEditorImpl'), {
    ssr: false,
    loading: ({ error }) => error ? <p role="alert">The editor failed to load. Reload the page to edit.</p> : null,
});
