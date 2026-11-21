import React from 'react';
import {Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, EASE_OUT} from './theme';

const IMG_W = 1080;
const IMG_H = 1834;

/** The real text-reply card (GET /claim/<id>/chart.png) on the paper ground, panned slowly so the type stays legible. */
export const DemoCard: React.FC<{src: string; seconds: number; pan?: number}> = ({src, seconds, pan = 0.62}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const scale = 0.66;
  const winH = 930;
  const w = IMG_W * scale;
  const h = IMG_H * scale;
  const maxPan = Math.max(0, h - winH) * pan;
  const u = Math.min(1, Math.max(0, (frame / fps - 0.8) / Math.max(1, seconds - 1.6)));
  const y = -maxPan * (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2);
  const a = EASE_OUT(frame / (fps * 0.6));
  return (
    <div style={{position: 'absolute', inset: 0, background: C.paper}}>
      <div
        style={{
          position: 'absolute',
          left: (1920 - w) / 2,
          top: 26,
          width: w,
          height: winH,
          overflow: 'hidden',
          borderRadius: 6,
          boxShadow: '0 18px 40px rgba(17,24,20,0.16), 0 0 0 1px rgba(17,24,20,0.12)',
          opacity: a,
        }}
      >
        <Img src={staticFile(src)} style={{position: 'absolute', left: 0, top: y, width: w, height: h}} />
      </div>
    </div>
  );
};
