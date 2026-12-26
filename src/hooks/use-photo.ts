import { useEffect, useState } from 'react';

import { loadPhoto } from '@/services/photos';

/** Where to show a photo from: `undefined` while looking, `null` when it is not to be had. */
export function usePhoto(id: string | null | undefined): string | null | undefined {
  const [found, setFound] = useState<{ id: string; uri: string | null } | null>(null);
  useEffect(() => {
    if (!id) return;
    let current = true;
    void loadPhoto(id).then((uri) => current && setFound({ id, uri }));
    return () => {
      current = false;
    };
  }, [id]);
  if (!id) return null;
  return found?.id === id ? found.uri : undefined;
}
