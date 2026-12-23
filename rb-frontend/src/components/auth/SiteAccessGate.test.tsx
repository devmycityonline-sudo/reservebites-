import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import SiteAccessGate from './SiteAccessGate';

function response(body: object): Response {
  return {
    ok: true,
    json: async () => body,
  } as Response;
}

function PinPrompt() {
  const location = useLocation();
  const next = new URLSearchParams(location.search).get('next');
  return <p>PIN prompt {next}</p>;
}

describe('SiteAccessGate', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('does not render protected content while checking access', async () => {
    let resolveStatus: (value: Response) => void = () => undefined;
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => {
      resolveStatus = resolve;
    }));

    render(
      <MemoryRouter initialEntries={['/orders']}>
        <SiteAccessGate>
          <p>Protected content</p>
        </SiteAccessGate>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
    resolveStatus(response({ enabled: true, granted: true }));
    expect(await screen.findByText('Protected content')).toBeInTheDocument();
  });

  it('redirects to the PIN route and preserves the requested path', async () => {
    fetchMock.mockResolvedValue(response({ enabled: true, granted: false }));

    render(
      <MemoryRouter initialEntries={['/orders?tab=pending']}>
        <SiteAccessGate>
          <Routes>
            <Route path="/orders" element={<p>Protected content</p>} />
            <Route path="/pin" element={<PinPrompt />} />
          </Routes>
        </SiteAccessGate>
      </MemoryRouter>,
    );

    expect(await screen.findByText('PIN prompt /orders?tab=pending')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('keeps the gate closed if Django returns an invalid status payload', async () => {
    fetchMock.mockResolvedValue(response({ enabled: false, granted: false }));

    render(
      <MemoryRouter initialEntries={['/orders']}>
        <SiteAccessGate>
          <p>Protected content</p>
        </SiteAccessGate>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Site access could not be checked');
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });
});
