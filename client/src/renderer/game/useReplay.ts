import { useEffect, useMemo, useState } from 'react';
import { clockAtTurn, replayState, type ReplayScript } from './replay';

const SPEEDS = [1, 2, 4] as const;

/** Điều khiển phát lại: lượt hiện tại, phát / tạm dừng, tốc độ. */
export function useReplay(script: ReplayScript, initialTurn: number, initiallyPlaying = false, stepMs = 700) {
  const [turn, setTurn] = useState(initialTurn);
  const [playing, setPlaying] = useState(initiallyPlaying);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const last = script.totalTurns;

  useEffect(() => {
    if (!playing) return;
    if (turn >= last) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setTurn((x) => Math.min(last, x + 1)), stepMs / speed);
    return () => window.clearTimeout(t);
  }, [playing, turn, last, speed, stepMs]);

  const state = useMemo(() => replayState(script, turn), [script, turn]);

  return {
    turn,
    last,
    state,
    playing,
    speed,
    clock: clockAtTurn(script, turn),
    total: clockAtTurn(script, last),
    seek: (t: number) => setTurn(Math.max(0, Math.min(last, Math.round(t)))),
    first: () => (setPlaying(false), setTurn(0)),
    prev: () => (setPlaying(false), setTurn((x) => Math.max(0, x - 1))),
    next: () => (setPlaying(false), setTurn((x) => Math.min(last, x + 1))),
    end: () => (setPlaying(false), setTurn(last)),
    toggle: () => {
      if (turn >= last) setTurn(0);
      setPlaying((p) => !p);
    },
    cycleSpeed: () => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]),
  };
}
