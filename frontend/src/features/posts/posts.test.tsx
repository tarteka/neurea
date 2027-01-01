import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionContext, type Session } from '../session/session-context';
import type { Post } from './api';
import { PostComposer } from './PostComposer';
import { TimelinePage } from './TimelinePage';
import { forgetTimelines } from './timeline-memory';

afterEach(() => {
  cleanup();
  forgetTimelines();
  vi.unstubAllGlobals();
});

const post = (id: string, content = `texto ${id}`): Post => ({
  id,
  content,
  format: 'plain',
  // Como lo entrega el servidor: escapado.
  contentHtml: `<p>${content.replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</p>`,
  inReplyToId: null,
  contentWarning: null,
  sensitive: false,
  visibility: 'public',
  replyingTo: null,
  mentions: [],
  attachments: [],
  createdAt: '2026-01-01T10:00:00.000Z',
  editedAt: null,
  favourites: 0,
  boosts: 0,
  bookmarked: false,
  author: { username: 'ana', displayName: 'Ana', avatarUrl: null },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

const session: Session = {
  status: 'authenticated',
  login: () => Promise.resolve(),
  logout: () => Promise.resolve(),
};

const renderTimeline = () =>
  render(
    <SessionContext value={session}>
      <MemoryRouter>
        <TimelinePage />
      </MemoryRouter>
    </SessionContext>,
  );

describe('PostComposer', () => {
  it('no deja publicar vacío ni por encima del límite', async () => {
    const user = userEvent.setup();
    render(<PostComposer onPublished={() => {}} />);
    const button = screen.getByRole('button', { name: 'Publicar' });
    const box = screen.getByLabelText('¿Qué estás pensando?');
    expect(button).toHaveProperty('disabled', true);
    await user.click(box);
    await user.paste('a'.repeat(501));
    expect(button).toHaveProperty('disabled', true);
  });

  it('conserva el texto si el servidor falla', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(json({}, 500)));
    const user = userEvent.setup();
    render(<PostComposer onPublished={() => {}} />);
    const box = screen.getByLabelText<HTMLTextAreaElement>('¿Qué estás pensando?');
    await user.type(box, 'no perder');
    await user.click(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(box.value).toBe('no perder');
  });
});

describe('PostCard', () => {
  it('enlaza etiquetas y direcciones, y guarda una edición', async () => {
    const original = {
      ...post('1', 'ver #Uno en https://a.example'),
      contentHtml:
        '<p>ver <a href="/etiquetas/uno">#Uno</a> en <a href="https://a.example">https://a.example</a></p>',
    };
    vi.stubGlobal('fetch', (_url: string, init?: RequestInit) =>
      Promise.resolve(
        init?.method === 'PATCH'
          ? json({
              ...original,
              content: 'cambiado',
              contentHtml: '<p>cambiado</p>',
              editedAt: original.createdAt,
            })
          : json({ items: [original], nextCursor: null }),
      ),
    );
    const user = userEvent.setup();
    renderTimeline();
    const tag = await screen.findByRole('link', { name: '#Uno' });
    expect(tag.getAttribute('href')).toBe('/etiquetas/uno');
    expect(screen.getByRole('link', { name: 'https://a.example' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Editar' }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('cambiado')).toBeTruthy();
    expect(screen.getByText(/editada/)).toBeTruthy();
  });
});

describe('TimelinePage', () => {
  it('carga más páginas sin repetir publicaciones', async () => {
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve(
        url.includes('cursor=')
          ? json({ items: [post('2'), post('1')], nextCursor: null })
          : json({ items: [post('3'), post('2')], nextCursor: 'abc' }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderTimeline();
    await user.click(await screen.findByRole('button', { name: 'Cargar más' }));
    await screen.findByText('texto 1');
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
  });

  it('muestra lo escrito como texto y pide confirmación al eliminar', async () => {
    const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      Promise.resolve(
        init?.method === 'DELETE'
          ? new Response(null, { status: 204 })
          : json({ items: [post('1', '<img src=x>')], nextCursor: null }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderTimeline();
    const article = await screen.findByRole('article');
    expect(article.textContent).toContain('<img src=x>');
    expect(article.querySelector('img')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Eliminar' }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Sí, eliminar' }));
    expect(await screen.findByText('Todavía no hay publicaciones.')).toBeTruthy();
  });
});
