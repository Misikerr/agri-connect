import { useCallback, useEffect, useState } from 'react';
import { authenticatedRequest } from '@/services/api';

export function useResource<T>(path: string, enabled = true) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    if (!enabled) { setLoading(false); return () => { active = false; }; }
    setLoading(true);
    setError(null);
    void authenticatedRequest<T>(path).then(result => {
      if (active) setData(result);
    }).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Could not load this information');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [enabled, path, revision]);

  const reload = useCallback(() => setRevision(value => value + 1), []);
  return { data, loading, error, reload };
}
