import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemotePostCard } from '../posts/RemotePostCard';
import { SessionContext, type Session } from '../session/session-context';
import type { Account } from './api';
import { SearchPage } from './SearchPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const session: Session = {
  status: 'authenticated',
  login: () => Promise.resolve(),
  logout: () => Promise.resolve(),
};

const account: Account = {
  id: '1',
  handle: 'bob@otro.example',
  displayName: 'Bob',
  bioHtml: '<p>Soy <strong>bob</strong></p>',
  avatarUrl: null,
  url: 'https://otro.example/@bob',
  following: 'none',
  followsYou: false,
  followRequest: false,
  headerUrl: null,
  fields: [],
  blocked: false,
};

describe('SearchPage', () => {
  it('busca una cuenta, la sigue y cancela la solicitud', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      const following = init?.method === 'PUT' ? 'pending' : 'none';
      return Promise.resolve(new Response(JSON.stringify({ ...account, following })));
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(
      <SessionContext value={session}>
        <MemoryRouter>
          <SearchPage />
        </MemoryRouter>
      </SessionContext>,
    );

    await user.type(
      screen.getByRole('textbox', { name: /usuario/ }),
      ' @bob@otro.example ',
    );
    await user.click(screen.getByRole('button', { name: 'Buscar' }));
    await user.click(await screen.findByRole('button', { name: 'Seguir' }));
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      '/api/accounts/search?q=%40bob%40otro.example',
    );
    await user.click(await screen.findByRole('button', { name: 'Cancelar solicitud' }));
    expect(fetchMock.mock.lastCall?.[1]?.method).toBe('DELETE');
  });
});

describe('RemotePostCard', () => {
  it('oculta el contenido tras el aviso y enlaza al original', () => {
    render(
      <SessionContext value={session}>
        <MemoryRouter>
          <RemotePostCard
            post={{
              kind: 'remote',
              visibility: 'public',
              id: '2',
              postId: '2',
              liked: false,
              boosted: false,
              bookmarked: false,
              contentHtml: '<p>destripe</p>',
              contentWarning: 'aviso',
              url: 'https://otro.example/@bob/2',
              hasAttachments: true,
              attachments: [],
              createdAt: '2026-01-01T10:00:00.000Z',
              author: account,
            }}
          />
        </MemoryRouter>
      </SessionContext>,
    );
    expect(screen.getByText('aviso').closest('details')?.open).toBe(false);
    expect(screen.getByRole('time').closest('a')?.href).toBe(
      'https://otro.example/@bob/2',
    );
  });
});
