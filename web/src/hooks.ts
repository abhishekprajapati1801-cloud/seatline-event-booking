import { useEffect, useState } from 'react';
import type { ApiClient } from './api';
import { ApiError, errorMessage } from './api';

export function useResource<T>(client: ApiClient, path: string) {
  const [state, setState] = useState<{
    data?: T; error?: string; fields?: Record<string, string>; loading: boolean;
  }>({ loading: true });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState(previous => ({ data: previous.data, loading: true }));
    client<T>(path, { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setState({ data, loading: false });
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          const fields = error instanceof ApiError ? error.fields : undefined;
          setState({ error: errorMessage(error), fields, loading: false });
        }
      });
    return () => controller.abort();
  }, [client, path, revision]);

  return { ...state, refresh: () => setRevision(value => value + 1) };
}

export function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
