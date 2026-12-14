/**
 * Has the first load succeeded yet? After that a refetch (focus, pull to
 * refresh, a changed meal) updates the numbers in place instead of putting a
 * skeleton, a spinner or a full-screen error over them.
 */

import { useEffect, useState } from 'react';

export const useLoadedOnce = (loading: boolean, failed = false): boolean => {
  const [loadedOnce, setLoadedOnce] = useState(false);

  useEffect(() => {
    if (!loading && !failed) setLoadedOnce(true);
  }, [loading, failed]);

  return loadedOnce;
};

/** True only while the very first load is still running. */
export const useInitialLoading = (loading: boolean, failed = false): boolean =>
  !useLoadedOnce(loading, failed) && loading;
