import { describe, expect, it } from 'vitest';
import { htmlToText, sanitizeRemoteHtml } from './sanitize.ts';

describe('sanitizeRemoteHtml', () => {
  it.each([
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<svg><script>alert(1)</script></svg>',
    '<iframe src="https://x.example"></iframe>',
    '<style>body{display:none}</style>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="data:text/html,hola">x</a>',
    '<a href="//x.example">x</a>',
    '<a href="/api/session">x</a>',
    '<p onclick="alert(1)" style="x" class="y">x</p>',
  ])('neutraliza %s', (input) => {
    expect(sanitizeRemoteHtml(input)).not.toMatch(
      /script|onerror|onclick|iframe|<img|<svg|style|javascript:|data:|href="\/|class=/,
    );
  });

  it('conserva el formato y protege los enlaces', () => {
    const html = sanitizeRemoteHtml(
      '<p><a href="https://a.example/x"><span class="invisible">https://</span>a</a></p>',
    );
    expect(html).toContain('href="https://a.example/x"');
    expect(html).toContain('rel="nofollow noopener noreferrer ugc"');
    expect(html).toContain('<span class="invisible">');
  });

  it('extrae texto plano', () => {
    expect(htmlToText('<p>Ana &amp; <b>Bob</b></p>')).toBe('Ana & Bob');
  });
});
