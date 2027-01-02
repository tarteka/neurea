import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(path: string) {
  const profile = {
    username: 'ana',
    displayName: 'Ana',
    bio: '',
    fields: [],
    avatarUrl: null,
    headerUrl: null,
    manuallyApprovesFollowers: false,
    quotePolicy: 'anyone',
    createdAt: '2027-01-01T00:00:00.000Z',
  };
  const replies: Record<string, unknown> = {
    '/api/profile': profile,
    '/api/instance': { name: 'Neurea', description: '', logoUrl: null },
  };
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(
        new Response(JSON.stringify(replies[url] ?? { items: [], next: null })),
      ),
    ),
  );
  // jsdom no implementa los métodos de <dialog>.
  HTMLDialogElement.prototype.showModal = vi.fn();
  HTMLDialogElement.prototype.close = vi.fn();
  window.history.pushState({}, '', path);
  render(<App />);
}

describe('ruta del perfil', () => {
  it('muestra el perfil propio en /@usuario', async () => {
    open('/@ana');
    expect(await screen.findByRole('heading', { name: 'Ana' })).toBeDefined();
  });

  it.each(['/@otra', '/perfil'])('no reconoce %s', async (path) => {
    open(path);
    expect(
      await screen.findByRole('heading', { name: 'Página no encontrada' }),
    ).toBeDefined();
  });
});
