import { describe, expect, it } from 'vitest';
import { linksBack } from './link-verifier.ts';

const profile = 'https://social.example/perfil';

describe('enlaces verificados', () => {
  it('admite un enlace o un link con rel="me"', () => {
    for (const html of [
      `<a rel="nofollow me" href="${profile}">yo</a>`,
      `<head><link href="${profile}" rel="me"></head>`,
    ]) {
      expect(linksBack(html, [profile])).toBe(true);
    }
  });

  it('no se deja engañar', () => {
    for (const html of [
      `<a href="${profile}">sin rel</a>`,
      `<a rel="me" href="${profile}.evil.example">otra</a>`,
      `<!-- <a rel="me" href="${profile}">comentado</a> -->`,
      `<script>'<a rel="me" href="${profile}">'</script>`,
      `<p>&lt;a rel="me" href="${profile}"&gt;</p>`,
    ]) {
      expect(linksBack(html, [profile])).toBe(false);
    }
  });
});
