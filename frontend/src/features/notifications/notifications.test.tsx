import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemotePostCard } from '../posts/RemotePostCard';
import { SessionContext, type Session } from '../session/session-context';
import { NotificationsPage } from './NotificationsPage';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const session: Session = {
  status: 'authenticated',
  login: () => Promise.resolve(),
  logout: () => Promise.resolve(),
};
const author = {
  id: '1',
  handle: 'bob@otro.example',
  displayName: 'Bob',
  avatarUrl: null,
};

describe('NotificationsPage', () => {
  it('muestra los avisos y los marca como leídos', async () => {
    const account = {
      ...author,
      bioHtml: '',
      headerUrl: null,
      fields: [],
      url: 'https://otro.example/@bob',
      following: 'none',
      followsYou: true,
      followRequest: false,
      blocked: false,
    };
    const fetchMock = vi.fn((url: string, init?: RequestInit) =>
      Promise.resolve(
        url === '/api/accounts/1'
          ? new Response(JSON.stringify(account))
          : init?.method === 'POST'
            ? new Response(null, { status: 204 })
            : new Response(
                JSON.stringify({
                  items: [
                    {
                      id: 'n1',
                      kind: 'follow',
                      createdAt: '2026-01-01T10:00:00.000Z',
                      read: false,
                      account: author,
                      post: null,
                    },
                  ],
                  nextCursor: null,
                }),
              ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(
      <SessionContext value={session}>
        <MemoryRouter>
          <NotificationsPage />
        </MemoryRouter>
      </SessionContext>,
    );
    expect(await screen.findByText('Te sigue')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Seguir' })).toBeDefined();
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
        '/api/notifications/read',
      ),
    );
  });
});

describe('reacciones', () => {
  it('marca y desmarca un favorito', async () => {
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    render(
      <SessionContext value={session}>
        <MemoryRouter>
          <RemotePostCard
            post={{
              kind: 'remote',
              visibility: 'public',
              id: 'e1',
              postId: 'p1',
              liked: false,
              boosted: false,
              bookmarked: false,
              contentHtml: '<p>hola</p>',
              contentWarning: null,
              url: 'https://otro.example/1',
              hasAttachments: false,
              attachments: [],
              createdAt: '2026-01-01T10:00:00.000Z',
              author,
            }}
          />
        </MemoryRouter>
      </SessionContext>,
    );
    const button = screen.getByRole('button', { name: 'Favorito' });
    await user.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    await user.click(button);
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/api/remote-posts/p1/like', 'PUT'],
      ['/api/remote-posts/p1/like', 'DELETE'],
    ]);
  });
});
