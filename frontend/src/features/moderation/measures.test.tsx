import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MeasuresForm } from './MeasuresForm';

afterEach(cleanup);

describe('MeasuresForm', () => {
  it('envía solo las medidas, no el resto de la fila, y el motivo aparte', async () => {
    const onSave = vi.fn(() => Promise.resolve());
    const row = {
      kind: 'domain',
      label: 'malo.example',
      accountId: null,
      reason: '',
      blocked: false,
      silenced: true,
      sensitive: false,
      rejectMedia: false,
    };
    render(
      <MemoryRouter>
        <MeasuresForm initial={row} reason="" onSave={onSave} />
      </MemoryRouter>,
    );
    const user = userEvent.setup();

    await user.type(screen.getByLabelText(/Motivo/), 'Spam');
    await user.click(screen.getByRole('button', { name: 'Guardar medidas' }));

    expect(onSave).toHaveBeenCalledWith(
      { blocked: false, silenced: true, sensitive: false, rejectMedia: false },
      'Spam',
    );
  });
});
