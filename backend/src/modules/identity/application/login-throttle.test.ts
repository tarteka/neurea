import { describe, expect, it } from 'vitest';
import { TooManyAttemptsError } from '../domain/account.ts';
import { createLoginThrottle } from './login-throttle.ts';

const fail = (
  throttle: ReturnType<typeof createLoginThrottle>,
  client: string,
  n = 5,
) => {
  for (let i = 0; i < n; i++) throttle.attempt(client);
};

describe('createLoginThrottle', () => {
  it('bloquea al sexto intento y libera al pasar la ventana', () => {
    let time = 0;
    const throttle = createLoginThrottle(() => time);
    fail(throttle, 'a');
    expect(() => throttle.attempt('a')).toThrow(TooManyAttemptsError);
    expect(() => throttle.attempt('b')).not.toThrow();
    time += 15 * 60_000;
    expect(() => throttle.attempt('a')).not.toThrow();
  });

  it('aplica un techo global por minuto', () => {
    const throttle = createLoginThrottle(() => 0);
    for (let i = 0; i < 6; i++) fail(throttle, `c${i}`);
    expect(() => throttle.attempt('nuevo')).toThrow(TooManyAttemptsError);
  });
});
