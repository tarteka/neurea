import { describe, expect, it } from 'vitest';
import { effective, type Restriction } from './restriction.ts';

const rule = (
  kind: Restriction['kind'],
  value: string,
  measures: Partial<Restriction>,
): Restriction => ({
  id: value,
  kind,
  value,
  label: value,
  silenced: false,
  sensitive: false,
  rejectMedia: false,
  ...measures,
});

describe('effective', () => {
  const rules = [
    rule('domain', 'ruido.example', { silenced: true }),
    rule('account', 'https://sub.ruido.example/u/x', { sensitive: true }),
    rule('account', 'https://a.example/u/y', { silenced: true }),
  ];

  it('suma lo del dominio y lo de la cuenta', () => {
    expect(effective(rules, 'https://sub.ruido.example/u/x')).toMatchObject({
      silenced: true,
      accountSilenced: false,
      sensitive: true,
      rejectMedia: false,
    });
  });

  it('distingue la cuenta silenciada y no toca a las demás', () => {
    expect(effective(rules, 'https://a.example/u/y').accountSilenced).toBe(true);
    expect(effective(rules, 'https://a.example/u/z').silenced).toBe(false);
  });
});
