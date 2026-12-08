import { useEffect, useEffectEvent } from 'react';

/**
 * Calls `save` whenever the page-wide edit mode is toggled while `shouldSave` is true
 * (the item is open for editing or has unsaved changes). Only a toggle triggers it, not
 * other re-renders; `shouldSave` and `save` are read from the latest render.
 */
export function useSaveOnEditModeToggle(editModeEnabled: boolean, shouldSave: boolean, save: () => void) {
  const onToggle = useEffectEvent(() => {
    if (shouldSave) save();
  });
  useEffect(() => {
    onToggle();
  }, [editModeEnabled]);
}
