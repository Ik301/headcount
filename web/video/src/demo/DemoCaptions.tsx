import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {Word} from '../lib/types';
import {C, SANS} from './theme';

/** Caption pages: break at sentence ends, or at a comma when the page already has a few words; two lines max. */
export function pages(words: Word[], maxWords = 11, maxChars = 62): Word[][] {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    const chars = cur.map((x) => x.text).join(' ').length + w.text.length + 1;
    if (cur.length && (cur.length >= maxWords || chars > maxChars)) {
      out.push(cur);
      cur = [];
    }
    cur.push(w);
    if (/[.?!]$/.test(w.text) || (/[,;:]$/.test(w.text) && cur.length >= 4)) {
      out.push(cur);
      cur = [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

export type CapTrack = {start: number; words: Word[]; tone: 'paper' | 'ink'};

/** Sentence-case captions in the product's type, sitting on the ground (no box). Spoken words are full strength. */
export const DemoCaptions: React.FC<{tracks: CapTrack[]}> = ({tracks}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const now = frame / fps;
  for (const tr of tracks) {
    const t = now - tr.start;
    if (t < -0.1 || t > (tr.words[tr.words.length - 1]?.end ?? 0) + 0.8) continue;
    const pg = pages(tr.words);
    const idx = pg.findIndex((p, i) => t >= p[0].start - 0.06 && t < (pg[i + 1]?.[0].start ?? p[p.length - 1].end + 0.6) - 0.06);
    if (idx < 0) return null;
    const page = pg[idx];
    const dark = tr.tone === 'ink';
    const base = dark ? C.bandInk : C.ink;
    return (
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 26, display: 'flex', justifyContent: 'center', pointerEvents: 'none'}}>
        <div
          style={{
            width: 1360,
            textAlign: 'center',
            fontFamily: SANS,
            fontWeight: 500,
            fontSize: 38,
            lineHeight: 1.26,
            letterSpacing: '-0.005em',
            color: base,
            textWrap: 'balance' as never,
          }}
        >
          {page.map((w, i) => (
            <span key={i} style={{opacity: t >= w.start - 0.02 ? 1 : 0.42}}>
              {w.text}
              {i < page.length - 1 ? ' ' : ''}
            </span>
          ))}
        </div>
      </div>
    );
  }
  return null;
};
