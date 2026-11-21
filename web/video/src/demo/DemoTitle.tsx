import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {C, EASE_OUT, MONO, SANS} from './theme';

/** Plain type on a flat product-colour ground. One quiet arrival, no kicker, no glow, no gradient. */
export const DemoTitle: React.FC<{title: string; subtitle?: string; tone: 'paper' | 'ink'; meta?: string}> = ({title, subtitle, tone, meta}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const dark = tone === 'ink';
  const a = EASE_OUT(frame / (fps * 0.7));
  const b = EASE_OUT((frame - 6) / (fps * 0.7));
  const c = EASE_OUT((frame - 14) / (fps * 0.7));
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: dark ? C.band : C.paper,
        color: dark ? C.bandInk : C.ink,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '0 240px',
      }}
    >
      <div
        style={{
          fontFamily: SANS,
          fontWeight: 700,
          fontSize: title.length > 12 ? 112 : 168,
          lineHeight: 1.0,
          letterSpacing: '-0.035em',
          opacity: a,
          transform: `translateY(${(1 - a) * 14}px)`,
          textWrap: 'balance' as never,
        }}
      >
        {title}
      </div>
      {subtitle && (
        <div
          style={{
            fontFamily: SANS,
            fontWeight: 450,
            fontSize: 46,
            lineHeight: 1.25,
            marginTop: 28,
            color: dark ? C.bandCap : C.cap,
            opacity: b,
            transform: `translateY(${(1 - b) * 10}px)`,
          }}
        >
          {subtitle}
        </div>
      )}
      {meta && (
        <div style={{fontFamily: MONO, fontSize: 26, marginTop: 64, color: dark ? C.bandCap : C.cap, opacity: c}}>{meta}</div>
      )}
    </div>
  );
};
