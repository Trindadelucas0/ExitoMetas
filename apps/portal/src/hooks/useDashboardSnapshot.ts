import { useEffect, useState } from 'react';
import { emptySnapshot, type DashboardSnapshot } from '@exito/shared';

export function useDashboardSnapshot(): { snapshot: DashboardSnapshot; loading: boolean } {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(emptySnapshot);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/dashboard', { credentials: 'include', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('Falha ao carregar o painel.');
        return response.json() as Promise<{ data: DashboardSnapshot }>;
      })
      .then((result) => setSnapshot(result.data))
      .catch((error: unknown) => { if (!(error instanceof DOMException && error.name === 'AbortError')) setSnapshot(emptySnapshot); })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);
  return { snapshot, loading };
}
