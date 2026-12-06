import { useState } from 'react';

import { friendlyError } from '@/lib/errors';
import { pickLabPdf, readLab, setLastLab } from '@/services/labs';
import type { LabResult } from '@/services/labs';

/** "Upload PDF": pick a lab report, read it, keep the result for the result screen, then `onRead`. */
export function useLabUpload(onRead: (result: LabResult) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload() {
    setError(null);
    setBusy(true);
    try {
      const file = await pickLabPdf();
      if (!file) return;
      const result = await readLab(file);
      setLastLab(result);
      onRead(result);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return { upload: () => void upload(), busy, error };
}
