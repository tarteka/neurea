import { describe, expect, it } from 'vitest';
import { withRemoteEmojis } from './emojis.ts';
import { postHtml } from './render.ts';

const url = 'https://a.example/x.png';

describe('emoticonos', () => {
  it('se ven como imagen en lo propio, salvo en código y direcciones', () => {
    const links = { emojis: new Map([['ok', '/api/emojis/ok']]) };
    expect(postHtml(':ok: :no:', 'plain', links)).toBe(
      '<p><img class="emoji" src="/api/emojis/ok" alt=":ok:" title=":ok:"> :no:</p>',
    );
    expect(postHtml('`:ok:`', 'markdown', links)).not.toContain('<img');
    expect(postHtml('https://a.example/:ok:', 'plain', links)).not.toContain('<img');
    expect(postHtml('10:ok:30', 'plain', links)).not.toContain('<img');
  });

  it('los ajenos solo entran en el texto y con direcciones web', () => {
    const html = '<p><a href="https://b.example/ :x: ">:x:</a></p>';
    expect(withRemoteEmojis(html, [{ shortcode: 'x', url }])).toBe(html);
    const two = [
      { shortcode: 'xx', url },
      { shortcode: 'yy', url: 'javascript:alert(1)' },
    ];
    const done = withRemoteEmojis('<p title=":xx:">:xx: :yy:</p>', two);
    expect(done.match(/<img/g)).toHaveLength(1);
    expect(done).toContain('<p title=":xx:">');
    expect(done).toContain(':yy:</p>');
  });
});
