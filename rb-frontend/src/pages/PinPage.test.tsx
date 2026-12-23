import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import PinPage from './PinPage';

function response(body: object, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    json: async () => body,
  } as Response;
}

describe('PinPage', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValue(response({ enabled: true, granted: false }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('masks the PIN and displays the server error for an incorrect entry', async () => {
    fetchMock.mockResolvedValueOnce(response({ enabled: true, granted: false }));
    fetchMock.mockResolvedValueOnce(response({ success: false, error: 'Incorrect PIN.' }, 401));

    render(
      <MemoryRouter initialEntries={['/pin']}>
        <Routes>
          <Route path="/pin" element={<PinPage />} />
        </Routes>
      </MemoryRouter>,
    );

    const pinInput = await screen.findByLabelText('Site PIN');
    expect(pinInput).toHaveAttribute('type', 'password');
    expect(pinInput).toHaveAttribute('inputmode', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Show PIN' }));
    expect(pinInput).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Hide PIN' }));
    expect(pinInput).toHaveAttribute('type', 'password');
    fireEvent.change(pinInput, { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enter site' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect PIN.');
  });

  it('returns to the originally requested page after successful verification', async () => {
    fetchMock.mockResolvedValueOnce(response({ enabled: true, granted: false }));
    fetchMock.mockResolvedValueOnce(response({ success: true, redirect: '/restaurants?city=blr' }));

    render(
      <MemoryRouter initialEntries={['/pin?next=%2Frestaurants%3Fcity%3Dblr']}>
        <Routes>
          <Route path="/pin" element={<PinPage />} />
          <Route path="/restaurants" element={<p>Requested page</p>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.change(await screen.findByLabelText('Site PIN'), { target: { value: '2468' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enter site' }));

    expect(await screen.findByText('Requested page')).toBeInTheDocument();
  });
});
