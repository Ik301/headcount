import React from 'react';
import {Freeze, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {cameraAt} from '../lib/camera';
import {cursorAt, cursorIdle, lastClick} from '../lib/timeline';
import {ClickRipple, Cursor} from '../components/Cursor';
import {PlannedSeg, ScreenSeg, captureAt} from './plan';
import {C, MONO} from './theme';

const FRAME_W = 0.86; // share of the 1920 canvas the recording takes; the rest is ground for captions

/** The recording in a hairline frame on the band colour, with the moving camera and the rendered cursor. */
export const DemoScreen: React.FC<{p: PlannedSeg}> = ({p}) => {
  const seg = p.seg as ScreenSeg;
  const tl = p.tl!;
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const s = frame / fps;
  const {t, piece} = captureAt(p, s);
  const W = tl.viewport.width;
  const H = tl.viewport.height;
  const frameW = width * FRAME_W;
  const k = frameW / W;
  const frameH = H * k;
  const top = 30;
  const cam = cameraAt(tl, seg.zooms, t);
  const tx = W / 2 - cam.cx * cam.scale;
  const ty = H / 2 - cam.cy * cam.scale;
  const cur = cursorAt(tl, t);
  const click = lastClick(tl, t);
  const press = click.age < 0.12 ? 1 - click.age / 0.12 : 0;
  const idle = cursorIdle(tl, t);
  const cursorOpacity = 1 - Math.min(1, Math.max(0, (idle - 1.3) / 0.4));
  const sped = piece && piece.rate !== 1 && piece.label !== '';

  const leadF = Math.round(p.lead * fps);
  const src = staticFile(`${seg.capture}/proxy.mp4`);
  const vid = (key: string, trimSec: number, rate: number) => (
    <OffthreadVideo
      key={key}
      src={src}
      trimBefore={Math.round(trimSec * fps)}
      playbackRate={rate}
      muted
      style={{position: 'absolute', left: 0, top: 0, width: W, height: H}}
    />
  );
  const pieces = p.pieces;
  const last = pieces[pieces.length - 1];
  const lastLen = Math.max(1, Math.round(last.localDur * fps));
  const endF = leadF + Math.round(last.localStart * fps) + lastLen;

  return (
    <div style={{position: 'absolute', inset: 0, background: C.band}}>
      <div
        style={{
          position: 'absolute',
          left: (width - frameW) / 2,
          top,
          width: frameW,
          height: frameH,
          borderRadius: 10,
          overflow: 'hidden',
          boxShadow: '0 18px 40px rgba(0,0,0,0.35), 0 0 0 1px rgba(238,241,233,0.10)',
          background: C.paper,
        }}
      >
        <div style={{position: 'absolute', width: W, height: H, transformOrigin: '0 0', transform: `scale(${k}) translate(${tx}px, ${ty}px) scale(${cam.scale})`}}>
          {leadF > 0 && (
            <Sequence from={0} durationInFrames={leadF}>
              <Freeze frame={0}>{vid('lead', pieces[0].capFrom, 1)}</Freeze>
            </Sequence>
          )}
          {pieces.map((pc, i) => (
            <Sequence key={i} from={leadF + Math.round(pc.localStart * fps)} durationInFrames={Math.max(1, Math.round(pc.localDur * fps))}>
              {vid(`p${i}`, pc.capFrom, pc.rate)}
            </Sequence>
          ))}
          <Sequence from={endF}>
            <Freeze frame={0}>{vid('tail', Math.max(0, last.capTo - 1 / fps), 1)}</Freeze>
          </Sequence>
          <ClickRipple x={click.x} y={click.y} age={click.age} rgb="17,24,20" />
          <div style={{opacity: cursorOpacity}}>
            <Cursor x={cur.x} y={cur.y} press={press} size={30} />
          </div>
        </div>
      </div>
      {sped && (
        <div
          style={{
            position: 'absolute',
            right: (width - frameW) / 2 + 22,
            top: top + 22,
            fontFamily: MONO,
            fontSize: 24,
            color: C.ink,
            background: C.card,
            border: `1px solid ${C.rule}`,
            borderRadius: 6,
            padding: '6px 12px',
          }}
        >
          {piece!.label ?? `Sped up ${piece!.rate}x`}
        </div>
      )}
    </div>
  );
};
