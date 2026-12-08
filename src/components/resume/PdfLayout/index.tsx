import React from 'react';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const MAX_CSS_BYTES = 2 * 1024 * 1024;

const collectCssFiles = (dir: string): string[] => {
  const files: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) files.push(...collectCssFiles(full));
    else if (entry.endsWith('.css')) files.push(full);
  }
  return files.sort();
};

const readInlineCss = (): string => {
  const cssPath = join(process.cwd(), '.next', 'static', 'css');
  if (!existsSync(cssPath)) return '';
  let css = '';
  let total = 0;
  for (const file of collectCssFiles(cssPath)) {
    if (total > MAX_CSS_BYTES) break;
    const content = readFileSync(file, 'utf8');
    total += Buffer.byteLength(content);
    css += `${content}\n`;
  }
  return css;
};

const PDFLayout = ({ children }: { children?: React.ReactNode }) => {
  const css = readInlineCss();
  return (
    <html>
      <head>
        <meta charSet="utf8" />
        {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      </head>
      <body className="pdf-export">
        {children}
      </body>
    </html>
)};

export default PDFLayout;
