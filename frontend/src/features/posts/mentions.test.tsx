import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MentionTextarea } from './MentionTextarea';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Field() {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState('');
  return (
    <MentionTextarea ref={ref} value={value} onChange={setValue} aria-label="Texto" />
  );
}

describe('MentionTextarea', () => {
  it('sugiere contactos sin repetirlos y completa la mención con Enter', async () => {
    const eva = { id: '1', handle: 'eva@otro.example', displayName: 'Eva' };
    const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json({ items: [{ ...eva, avatarUrl: null }] })),
    );
    vi.stubGlobal('fetch', fetchMock);
    render(<Field />);
    const user = userEvent.setup();
    const field = screen.getByLabelText('Texto');

    await user.type(field, 'un correo a@b.es');
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(field, ' hola @ev');
    expect(await screen.findAllByRole('option')).toHaveLength(1);
    await user.keyboard('{Enter}');

    expect(field).toHaveProperty('value', 'un correo a@b.es hola @eva@otro.example ');
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
