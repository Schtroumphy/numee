import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HEALTH_REFRESH_MS } from '../api/health';
import { mockApiFetch } from '../test/render';
import { HealthStatus } from './HealthStatus';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('HealthStatus', () => {
  it('succès puis échec au poll suivant : « Serveur indisponible »', async () => {
    vi.useFakeTimers();
    const fetchMock = mockApiFetch();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <HealthStatus />
      </QueryClientProvider>,
    );
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(screen.getByRole('status')).toHaveTextContent('Serveur disponible');

    fetchMock.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')));
    await act(() => vi.advanceTimersByTimeAsync(HEALTH_REFRESH_MS + 100));
    expect(fetchMock.mock.calls.length).toBeGreaterThan(1);
    expect(screen.getByRole('status')).toHaveTextContent('Serveur indisponible');
  });
});
