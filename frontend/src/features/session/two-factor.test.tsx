import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from './LoginPage';
import { SessionContext, type Session } from './session-context';
import { SessionProvider } from './SessionProvider';
import { TwoFactorForm } from './TwoFactorForm';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const reply = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('LoginPage', () => {
  it('pide el código cuando el servidor lo exige y lo envía', async () => {
    const login = vi.fn<Session['login']>();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method !== 'POST') return reply({ error: 'unauthorized' }, 401);
      const body = JSON.parse(String(init.body)) as { code?: string };
      if (!body.code) return reply({ error: 'second_factor_required' }, 401);
      login('', '', body.code);
      return Promise.resolve(new Response(null, { status: 204 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SessionProvider>
          <LoginPage />
        </SessionProvider>
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Usuario'), 'ana');
    await user.type(screen.getByLabelText('Contraseña'), 'una-de-prueba');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await user.type(await screen.findByLabelText(/Código/), '123456');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(login).toHaveBeenCalledWith('', '', '123456');
  });
});

describe('TwoFactorForm', () => {
  it('activa: contraseña, QR, código y códigos de recuperación', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          return reply({ secret: 'GEZDGNBVGY3TQOJQ', username: 'ana' });
        }
        if (init?.method === 'PUT') return reply({ recoveryCodes: ['AAAAA-BBBBB'] });
        return reply({ enabled: false, recoveryCodesLeft: 0 });
      }),
    );
    const user = userEvent.setup();
    const session: Session = {
      status: 'authenticated',
      login: () => Promise.resolve(),
      logout: () => Promise.resolve(),
    };
    render(
      <SessionContext value={session}>
        <TwoFactorForm />
      </SessionContext>,
    );

    await user.type(await screen.findByLabelText('Contraseña'), 'una-de-prueba');
    await user.click(screen.getByRole('button', { name: 'Activar' }));
    const qr = await screen.findByRole('img', { name: /QR/ });
    expect(qr.getAttribute('src')).toMatch(/^data:image\/svg\+xml,/);
    await user.type(screen.getByLabelText('Código'), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('AAAAA-BBBBB')).toBeDefined();
  });
});
