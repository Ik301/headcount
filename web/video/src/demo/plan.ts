// Demo edit: types for the segment spec and the planner that lays segments out on the master timeline.
// A segment is one cut of the film. Screen segments are cut out of a capture take; every segment can carry
// one voiceover line. Times are resolved against each capture's timeline.json (marks, clicks, typing).
import {Timeline, TimeRef, VoiceTrack, Word, Zoom} from '../lib/types';
import {resolveTime} from '../lib/timeline';

export const FPS = 30;

export type VoRef = {
  id: string; // public/vo/<id>.mp3 + .json
  /** Word `word` (nth occurrence, default 0) lands on capture time `at` (+offset). Screen segments only. */
  anchor?: {word: string; at: TimeRef; offset?: number; nth?: number};
  delay?: number; // otherwise: seconds after the segment starts
};
/** A cut out of the phone recording, in recording seconds; rate 2 plays at double speed. */
export type Clip = {from: number; to: number; rate?: number};
export const clipSeconds = (cs: Clip[]) => cs.reduce((a, c) => a + (c.to - c.from) / (c.rate ?? 1), 0);

export type SpeedSpan = {from: TimeRef; to: TimeRef; fromOffset?: number; toOffset?: number; rate: number; label?: string};

type Common = {id: string; gap?: number; dissolve?: number; captions?: boolean; vo?: VoRef; tail?: number};
export type ScreenSeg = Common & {
  kind: 'screen';
  capture: string; // folder under public/, e.g. 'capture/claim'
  from: TimeRef;
  fromOffset?: number;
  to: TimeRef;
  toOffset?: number;
  zooms: Zoom[];
  speed?: SpeedSpan[];
};
export type TitleSeg = Common & {kind: 'title'; title: string; subtitle?: string; seconds: number; tone: 'paper' | 'ink'; meta?: string};
export type PhoneSeg = Common & {kind: 'phone'; slot: 'open' | 'answer' | 'answer2'; minSeconds?: number};
/** A still image on the paper ground (the real text-reply card), panned slowly top to bottom. */
export type CardSeg = Common & {kind: 'card'; src: string; seconds: number; pan?: number};
export type Seg = ScreenSeg | TitleSeg | PhoneSeg | CardSeg;

export type DemoSpec = {
  segments: Seg[];
  /** Isaac's iPhone screen recording. Leave file undefined to render the labeled placeholder. */
  phone: {file?: string; open: Clip[]; answer: Clip[]; answer2: Clip[]};
  music: {file: string; underVo: number; gap: number; fadeIn: number; fadeOut: number};
};

export type Piece = {capFrom: number; capTo: number; rate: number; localStart: number; localDur: number; label?: string};
export type PlannedSeg = {
  seg: Seg;
  start: number; // composition seconds
  dur: number; // seconds this segment owns (the dissolve into the next one is drawn on top)
  lead: number; // seconds of frozen first frame before the capture starts moving
  pieces: Piece[];
  tl?: Timeline;
  voStart?: number; // composition seconds
  vo?: VoiceTrack;
};
export type Plan = {segs: PlannedSeg[]; total: number};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function buildPieces(tl: Timeline, seg: ScreenSeg): {pieces: Piece[]; capDur: number} {
  const from = resolveTime(tl, seg.from, seg.fromOffset ?? 0);
  const to = Math.min(resolveTime(tl, seg.to, seg.toOffset ?? 0), tl.duration);
  const spans = (seg.speed ?? [])
    .map((s) => ({a: resolveTime(tl, s.from, s.fromOffset ?? 0), b: resolveTime(tl, s.to, s.toOffset ?? 0), rate: s.rate, label: s.label}))
    .sort((p, q) => p.a - q.a);
  const pieces: Piece[] = [];
  let cur = from;
  let local = 0;
  const push = (a: number, b: number, rate: number, label?: string) => {
    if (b - a < 1e-3) return;
    const d = (b - a) / rate;
    pieces.push({capFrom: a, capTo: b, rate, localStart: local, localDur: d, label});
    local += d;
  };
  for (const s of spans) {
    push(cur, Math.max(cur, s.a), 1);
    push(Math.max(cur, s.a), Math.min(to, s.b), s.rate, s.label);
    cur = Math.min(to, s.b);
  }
  push(cur, to, 1);
  return {pieces, capDur: local};
}

export function planDemo(spec: DemoSpec, tls: Record<string, Timeline>, vos: Record<string, VoiceTrack>): Plan {
  const segs: PlannedSeg[] = [];
  let cursor = 0;
  spec.segments.forEach((seg, i) => {
    const gap = i === 0 ? 0 : seg.gap ?? 0.35;
    const start = cursor + gap;
    const vo = seg.vo ? vos[seg.vo.id] : undefined;
    let lead = 0;
    let pieces: Piece[] = [];
    let capDur = 0;
    let tl: Timeline | undefined;
    let voLocal = 0;
    if (seg.kind === 'screen') {
      tl = tls[seg.capture];
      ({pieces, capDur} = buildPieces(tl, seg));
      if (vo && seg.vo?.anchor) {
        const a = seg.vo.anchor;
        const hits = vo.words.map((w, k) => ({w, k})).filter(({w}) => norm(w.text) === norm(a.word));
        const hit = hits[a.nth ?? 0];
        if (!hit) throw new Error(`anchor word "${a.word}" not found in vo ${vo.id}`);
        const from = pieces[0].capFrom;
        const capT = resolveTime(tl, a.at, a.offset ?? 0);
        // composition-local time at which the anchor's capture time plays (assumes rate 1 up to there)
        let local = 0;
        for (const p of pieces) {
          if (capT >= p.capTo) local = p.localStart + p.localDur;
          else {
            local = p.localStart + Math.max(0, capT - p.capFrom) / p.rate;
            break;
          }
        }
        void from;
        const raw = local - hit.w.start;
        if (raw < 0) {
          lead = -raw;
          voLocal = 0;
        } else voLocal = raw;
      } else voLocal = seg.vo?.delay ?? 0.35;
    } else voLocal = seg.vo?.delay ?? 0.4;
    const voDur = vo ? vo.duration : 0;
    const visual = seg.kind === 'screen' ? lead + capDur : seg.kind === 'title' || seg.kind === 'card' ? seg.seconds : seg.kind === 'phone' ? Math.max(seg.minSeconds ?? 0, clipSeconds(spec.phone[seg.slot])) : 0;
    const voEnd = vo ? voLocal + voDur + (seg.tail ?? 0.55) : 0;
    const dur = Math.max(visual, voEnd);
    segs.push({seg, start, dur, lead, pieces, tl, voStart: vo ? start + voLocal : undefined, vo});
    cursor = start + dur;
  });
  return {segs, total: cursor + 0.6};
}

/** Capture time shown at segment-local seconds s (frozen before the first piece and after the last). */
export function captureAt(p: PlannedSeg, s: number): {t: number; piece?: Piece} {
  const a = s - p.lead;
  const first = p.pieces[0];
  if (a <= 0) return {t: first.capFrom, piece: first};
  for (const pc of p.pieces) {
    if (a < pc.localStart + pc.localDur) return {t: pc.capFrom + (a - pc.localStart) * pc.rate, piece: pc};
  }
  const last = p.pieces[p.pieces.length - 1];
  return {t: last.capTo, piece: undefined};
}

export const spokenWords = (vo: VoiceTrack): Word[] => vo.words;
