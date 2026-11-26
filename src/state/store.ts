import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseSeed, SAMPLE_DEPARTMENTS } from '../data/seed';
import { buildInitialState } from '../domain/normalize';
import type { Result } from '../domain/actions';
import type { AppState } from '../domain/types';

const STORAGE_KEY = 'unduit-erc-demo-state-v3';

/** Fresh, normalised state from the immutable seed (plus sample departments). */
export function freshState(): AppState {
  return buildInitialState(parseSeed(), SAMPLE_DEPARTMENTS).state;
}

export const importReport = buildInitialState(parseSeed(), SAMPLE_DEPARTMENTS).report;

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed?.version === 3 && parsed.devices && parsed.recoveries) return parsed;
    }
  } catch {
    /* storage unavailable or corrupt — fall back to seed */
  }
  return freshState();
}

export function useRecoveryStore() {
  const [state, setState] = useState<AppState>(load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  }, [state]);

  // Ref mirrors the latest committed state so actions are computed synchronously
  // and their result (success message / validation error) can be shown immediately.
  const ref = useRef(state);

  /** Apply a pure action; commit on success. */
  const run = useCallback((fn: (s: AppState) => Result): Result => {
    const result = fn(ref.current);
    if (result.ok) {
      ref.current = result.state;
      setState(result.state);
    }
    return result;
  }, []);

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    const s = freshState();
    ref.current = s;
    setState(s);
  }, []);

  return useMemo(() => ({ state, run, reset }), [state, run, reset]);
}
