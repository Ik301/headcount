import React from 'react';
import {AbsoluteFill, Audio, CalculateMetadataFunction, Sequence, interpolate, staticFile, useCurrentFrame} from 'remotion';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource/fragment-mono/400.css';
import {Timeline, VoiceTrack} from './lib/types';
import {DemoSpec, FPS, Plan, ScreenSeg, planDemo} from './demo/plan';
import {DemoScreen} from './demo/DemoScreen';
import {DemoTitle} from './demo/DemoTitle';
import {PhoneSlot} from './demo/PhoneSlot';
import {DemoCard} from './demo/DemoCard';
import {CapTrack, DemoCaptions} from './demo/DemoCaptions';
import {C} from './demo/theme';

export type DemoProps = {spec: DemoSpec; plan?: Plan};

export const calculateDemoMetadata: CalculateMetadataFunction<DemoProps> = async ({props}) => {
  const {spec} = props;
  const tls: Record<string, Timeline> = {};
  const vos: Record<string, VoiceTrack> = {};
  for (const s of spec.segments) {
    if (s.kind === 'screen' && !tls[s.capture]) tls[s.capture] = await (await fetch(staticFile(`${s.capture}/timeline.json`))).json();
    if (s.vo && !vos[s.vo.id]) vos[s.vo.id] = await (await fetch(staticFile(`vo/${s.vo.id}.json`))).json();
  }
  const plan = planDemo(spec, tls, vos);
  console.log('PLAN ' + JSON.stringify(plan.segs.map((p) => [p.seg.id, +p.start.toFixed(2), +p.dur.toFixed(2), +(p.lead).toFixed(2), p.voStart === undefined ? null : +p.voStart.toFixed(2)])) + ' total ' + plan.total.toFixed(2));
  return {durationInFrames: Math.ceil(plan.total * FPS), fps: FPS, props: {...props, plan}};
};

const toneOf = (kind: string, tone?: string): 'paper' | 'ink' => (kind === 'screen' || tone === 'ink' ? 'ink' : 'paper');

export const Demo: React.FC<DemoProps> = ({spec, plan}) => {
  const frame = useCurrentFrame();
  if (!plan) return null;
  const segs = plan.segs;
  const capTracks: CapTrack[] = segs
    .filter((p) => p.vo && p.voStart !== undefined && p.seg.captions !== false)
    .map((p) => ({start: p.voStart!, words: p.vo!.words, tone: toneOf(p.seg.kind, (p.seg as {tone?: string}).tone)}));

  // music: gap level, ducked to `underVo` while any VO line plays; fade in and out
  const m = spec.music;
  const ivs = segs.filter((p) => p.vo && p.voStart !== undefined).map((p) => [Math.round(p.voStart! * FPS), Math.round((p.voStart! + p.vo!.duration) * FPS)]);
  const totalF = Math.ceil(plan.total * FPS);
  const duck = Math.max(0, ...ivs.map(([a, b]) => interpolate(frame, [a - 12, a + 2, b - 2, b + 18], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})));
  const fade = interpolate(frame, [0, m.fadeIn * FPS, totalF - m.fadeOut * FPS, totalF], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const musicVol = (m.gap + (m.underVo - m.gap) * duck) * fade;

  return (
    <AbsoluteFill style={{background: C.paper}}>
      {segs.map((p, i) => {
        const nextStart = i + 1 < segs.length ? segs[i + 1].start : plan.total;
        const dis = i + 1 < segs.length ? Math.round((segs[i + 1].seg.dissolve ?? 0.3) * FPS) : 0;
        const from = Math.round(p.start * FPS);
        const len = Math.round(nextStart * FPS) - from + dis;
        const myDis = Math.round((p.seg.dissolve ?? 0.3) * FPS);
        return (
          <Sequence key={p.seg.id} from={from} durationInFrames={Math.max(1, len)} layout="none">
            <Fade frames={i === 0 ? 0 : myDis}>
              <AbsoluteFill>
                {p.seg.kind === 'screen' && <DemoScreen p={p} />}
                {p.seg.kind === 'title' && <DemoTitle title={p.seg.title} subtitle={p.seg.subtitle} tone={p.seg.tone} meta={p.seg.meta} />}
                {p.seg.kind === 'card' && <DemoCard src={p.seg.src} seconds={p.dur} pan={p.seg.pan} />}
                {p.seg.kind === 'phone' && <PhoneSlot slot={p.seg.slot} file={spec.phone.file} clips={spec.phone[p.seg.slot]} />}
              </AbsoluteFill>
            </Fade>
          </Sequence>
        );
      })}
      <DemoCaptions tracks={capTracks} />
      {segs.map(
        (p) =>
          p.vo && (
            <Sequence key={'vo-' + p.seg.id} from={Math.round(p.voStart! * FPS)}>
              <Audio src={staticFile(`vo/${p.vo.id}.mp3`)} volume={1} />
            </Sequence>
          ),
      )}
      <Audio src={staticFile(m.file)} volume={musicVol} />
    </AbsoluteFill>
  );
};

const Fade: React.FC<{frames: number; children: React.ReactNode}> = ({frames, children}) => {
  const f = useCurrentFrame();
  const o = frames > 0 ? interpolate(f, [0, frames], [0, 1], {extrapolateRight: 'clamp'}) : 1;
  return <AbsoluteFill style={{opacity: o}}>{children}</AbsoluteFill>;
};
export type {ScreenSeg};
