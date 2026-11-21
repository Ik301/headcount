import {Box, CaptureEvent, MoveSeg, TimeRef, Timeline} from './types';

export const easeInOutCubic = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const minJerk = (u: number) => 10 * u ** 3 - 15 * u ** 4 + 6 * u ** 5;
const speedCurve = (tau: number, k: number) => minJerk(Math.pow(clamp(tau, 0, 1), k));
function bez(s: MoveSeg, u: number): [number, number] {
  const m = 1 - u;
  const f = (a: number, b: number, c: number, d: number) => m ** 3 * a + 3 * m * m * u * b + 3 * m * u * u * c + u ** 3 * d;
  return [f(s.p0[0], s.c1[0], s.c2[0], s.p1[0]), f(s.p0[1], s.c1[1], s.c2[1], s.p1[1])];
}

export function resolveTime(tl: Timeline, ref: TimeRef, offset = 0): number {
  if (typeof ref === 'number') return ref + offset;
  if (ref === 'end') return tl.duration + offset;
  let [kind, arg] = ref.split(':');
  let useEnd = false; // 'typeend:0', 'moveend:2', 'scrollend:0' resolve to the event's end time t1
  if (/end$/.test(kind) && kind !== 'end') {
    kind = kind.replace(/end$/, '');
    useEnd = true;
  }
  let hit: CaptureEvent | undefined;
  if (kind === 'mark' || kind === 'focus') {
    hit = tl.events.find((e) => e.type === kind && (e as {label: string}).label === arg);
  } else {
    const n = Number(arg ?? 0);
    hit = tl.events.filter((e) => e.type === kind)[n];
  }
  if (!hit) throw new Error(`time ref not found in timeline: ${ref}`);
  const base = useEnd && 't1' in hit ? (hit as {t1: number}).t1 : hit.t;
  return base + offset;
}

export function focusBox(tl: Timeline, label: string): Box {
  const e = tl.events.find((x) => x.type === 'focus' && x.label === label);
  if (!e || e.type !== 'focus') throw new Error(`focus box not found: ${label}`);
  return e.box;
}

/** Cursor position (CSS px) at capture time t, replaying the exact curve capture.py drove. */
export function cursorAt(tl: Timeline, t: number): {x: number; y: number} {
  let x = tl.viewport.width * 0.62;
  let y = tl.viewport.height * 0.7;
  for (const e of tl.events) {
    if (e.t > t) break;
    if (e.type === 'cursor' || e.type === 'click') {
      x = e.x;
      y = e.y;
    } else if (e.type === 'move') {
      if (t >= e.t1) {
        [x, y] = e.to;
      } else if (e.segs) {
        // replay the exact Bezier pieces capture.py drove, each with its own duration and speed skew
        let rem = t - e.t;
        let pos: [number, number] = e.from;
        for (const s of e.segs) {
          const tau = clamp(rem / s.dur, 0, 1);
          pos = bez(s, speedCurve(tau, s.k));
          if (rem <= s.dur) break;
          rem -= s.dur;
        }
        [x, y] = pos;
      } else {
        const [sx, sy] = e.from;
        const [tx, ty] = e.to;
        const u = easeInOutCubic(clamp((t - e.t) / (e.t1 - e.t), 0, 1));
        const dx = tx - sx;
        const dy = ty - sy;
        const len = Math.hypot(dx, dy) || 1;
        const bump = Math.sin(Math.PI * u) * (e.arc ?? 0);
        x = sx + dx * u + (-dy / len) * bump;
        y = sy + dy * u + (dx / len) * bump;
      }
    }
  }
  return {x, y};
}

/** Seconds since the most recent click at or before t (Infinity if none) and where it was. */
export function lastClick(tl: Timeline, t: number): {age: number; x: number; y: number} {
  let best = {age: Infinity, x: 0, y: 0};
  for (const e of tl.events) {
    if (e.type === 'click' && e.t <= t) best = {age: t - e.t, x: e.x, y: e.y};
  }
  return best;
}

/** Seconds the cursor has been still at time t (moves and clicks reset it). */
export function cursorIdle(tl: Timeline, t: number): number {
  let lastActive = 0;
  for (const e of tl.events) {
    if (e.t > t) break;
    if (e.type === 'move') lastActive = Math.min(t, e.t1);
    else if (e.type === 'click' || e.type === 'cursor') lastActive = e.t;
  }
  return t - lastActive;
}
