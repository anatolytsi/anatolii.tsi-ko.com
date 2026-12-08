import React from 'react';
import Markdown, { MarkdownToJSX } from 'markdown-to-jsx';

const ALLOWED_TAGS = new Set([
  'a', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'hr', 'img', 'li', 'ol', 'p', 'pre', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul',
]);

export const safeLink = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length > 2048 || /[\\\u0000-\u001f\u007f]/.test(value)) return null;
  if (/^\/(?!\/)/.test(value) || value.startsWith('#')) return value;
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'mailto:'].includes(url.protocol) ? value : null;
  } catch {
    return null;
  }
};

const safeImage = (value: unknown): string | null =>
  typeof value === 'string' && value.length <= 2048 &&
  /^\/api\/(resume|portfolio)\/file\/[A-Za-z0-9._-]+$/.test(value) &&
  !value.includes('..') ? value : null;

export const SafeMarkdown = ({ children }: { children: string }) => (
  <Markdown options={{
    disableParsingRawHTML: true,
    createElement: ((tag: string, props: Record<string, unknown>, ...content: React.ReactNode[]) => {
      if (!ALLOWED_TAGS.has(tag)) return <>{content}</>;
      if (tag === 'a') {
        const href = safeLink(props.href);
        return href ? <a href={href} rel="noopener noreferrer">{content}</a> : <>{content}</>;
      }
      if (tag === 'img') {
        const src = safeImage(props.src);
        return src ? <img src={src} alt={typeof props.alt === 'string' ? props.alt.slice(0, 500) : ''} /> : <></>;
      }
      return React.createElement(tag as keyof React.JSX.IntrinsicElements, null, ...content);
    }) as MarkdownToJSX.CreateElement,
  }}>{children}</Markdown>
);
