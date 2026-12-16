import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { createQueryClient } from '../api/query-client';

export function Providers({ children }: { readonly children: ReactNode }) {
  const [client] = useState(() =>
    createQueryClient({
      defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
    }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
