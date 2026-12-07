import { processState } from '@/lib/process-state';

type Listener = () => void;

const state = processState('contentVersion', () => ({ generation: 0, listeners: new Set<Listener>() }));

export const getContentGeneration = (): number => state.generation;

export const onContentChanged = (): void => {
  state.generation += 1;
  for (const listener of [...state.listeners]) {
    try {
      listener();
    } catch (error) {
      console.error('[content-version] listener failed', error);
    }
  }
};

export const subscribeContentChanged = (listener: Listener): (() => void) => {
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
};
