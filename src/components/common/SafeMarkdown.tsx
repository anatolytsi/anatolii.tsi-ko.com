import React from 'react';
import Markdown, { MarkdownToJSX } from 'markdown-to-jsx';
import { imageSrcSet } from '@/lib/image-variants';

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

export const safeImage = (value: unknown): string | null =>
  typeof value === 'string' && value.length <= 2048 &&
  /^\/api\/(resume|portfolio)\/file\/[A-Za-z0-9._-]+$/.test(value) &&
  !value.includes('..') ? value : null;

const MARKDOWN_IMAGE_SIZES = '(max-width: 960px) 100vw, 960px';

export const SafeMarkdown = ({ children }: { children: string }) => (
  <Markdown options={{
    disableParsingRawHTML: true,
    // Keep markdown-to-jsx's key (lists of siblings need it) and the start of an ordered list; drop every other prop.
    createElement: ((tag: string, props: Record<string, unknown> | null, ...content: React.ReactNode[]) => {
      const key = typeof props?.key === 'string' || typeof props?.key === 'number' ? props.key : undefined;
      if (!ALLOWED_TAGS.has(tag)) return <React.Fragment key={key}>{content}</React.Fragment>;
      if (tag === 'a') {
        const href = safeLink(props?.href);
        return href ? <a key={key} href={href} rel="noopener noreferrer">{content}</a> : <React.Fragment key={key}>{content}</React.Fragment>;
      }
      if (tag === 'img') {
        const src = safeImage(props?.src);
        const srcSet = imageSrcSet(src);
        return src ? <img key={key} src={src} srcSet={srcSet} sizes={srcSet && MARKDOWN_IMAGE_SIZES}
                          alt={typeof props?.alt === 'string' ? props.alt.slice(0, 500) : ''} /> : <React.Fragment key={key} />;
      }
      const start = tag === 'ol' ? Number(props?.start) : NaN;
      const attrs = Number.isInteger(start) && start > 1 && start < 1e6 ? { key, start } : { key };
      return React.createElement(tag as keyof React.JSX.IntrinsicElements, attrs, ...content);
    }) as MarkdownToJSX.CreateElement,
  }}>{children}</Markdown>
);
