import React from 'react';
import {Freeze, OffthreadVideo, Sequence, staticFile, useVideoConfig} from 'remotion';
import {Clip} from './plan';
import {C, MONO, SANS} from './theme';

const SCREEN_H = 910;
const SCREEN_W = Math.round((SCREEN_H * 1080) / 2348);

/**
 * The phone shots. With `file` set it plays the iPhone screen recording as hard cuts between `clips`, in a plain
 * phone frame on the paper ground (no zoom, so on-screen type stays legible). Without `file` it draws a clearly
 * labeled placeholder so nobody mistakes it for the final shot.
 */
export const PhoneSlot: React.FC<{slot: 'open' | 'answer' | 'answer2'; file?: string; clips: Clip[]}> = ({slot, file, clips}) => {
  const {fps} = useVideoConfig();
  const todo =
    slot === 'open'
      ? ['You text the claim to the number:', 'Was Jensen Huang\u2019s mistress a Chinese spy?']
      : [
          'The reply arrives:',
          '1. Mostly real people, less automation than usual. 2% of the 443 posts making this claim come from likely automated accounts. Across all posts about the Jensen Huang story: 4.5%.',
          '2. The card image (baseline marker: all Huang-story posts 4.5%).',
          '3. The numbered menu. Then you send 2, then 4.',
        ];
  let at = 0;
  const seqs = clips.map((c, i) => {
    const len = Math.max(1, Math.round(((c.to - c.from) / (c.rate ?? 1)) * fps));
    const from = at;
    at += len;
    return {c, len, from, i};
  });
  const lastIdx = seqs.length - 1;
  const vid = (c: Clip, k: string) => (
    <OffthreadVideo
      key={k}
      src={staticFile(file!)}
      trimBefore={Math.round(c.from * fps)}
      playbackRate={c.rate ?? 1}
      muted
      style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover'}}
    />
  );
  return (
    <div style={{position: 'absolute', inset: 0, background: C.paper, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', gap: 120, paddingTop: 26}}>
      <div
        style={{
          width: SCREEN_W + 20,
          height: SCREEN_H + 20,
          borderRadius: 66,
          border: file ? `10px solid ${C.ink}` : `3px dashed ${C.ink}`,
          boxSizing: 'border-box',
          background: file ? '#000' : C.card,
          overflow: 'hidden',
          position: 'relative',
          boxShadow: file ? '0 20px 44px rgba(17,24,20,0.20)' : 'none',
        }}
      >
        {file ? (
          <>
            {seqs.map(({c, len, from, i}) => (
              <Sequence key={i} from={from} durationInFrames={len}>
                {vid(c, 'c' + i)}
              </Sequence>
            ))}
            <Sequence from={at}>
              <Freeze frame={0}>{vid({...clips[lastIdx], from: Math.max(0, clips[lastIdx].to - 1 / fps), rate: 1}, 'tail')}</Freeze>
            </Sequence>
          </>
        ) : (
          <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18, fontFamily: MONO, color: C.cap, textAlign: 'center', padding: 30}}>
            <div style={{fontSize: 24, letterSpacing: '0.04em', textTransform: 'uppercase'}}>Placeholder</div>
            <div style={{fontFamily: SANS, fontWeight: 600, fontSize: 38, color: C.ink, lineHeight: 1.15}}>iPhone screen recording goes here</div>
            <div style={{fontSize: 22}}>slot: {slot === 'open' ? 'opening, claim sent' : 'answer, then the follow-ups'}</div>
          </div>
        )}
      </div>
      {!file && (
        <div style={{width: 640, fontFamily: SANS, color: C.ink, paddingTop: 80}}>
          <div style={{fontFamily: MONO, fontSize: 24, color: C.cap, marginBottom: 22}}>What the recording needs to show</div>
          {todo.map((l, i) => (
            <div key={i} style={{fontSize: i === 0 ? 34 : 29, fontWeight: i === 0 ? 600 : 450, lineHeight: 1.3, marginBottom: 16, color: i === 0 ? C.ink : C.cap}}>
              {l}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
