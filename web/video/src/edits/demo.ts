import {DemoSpec} from '../demo/plan';

/**
 * The Headcount demo. Voiceover lines live in tts/demo-script.json (ids d01..d10); captures in capture/capture.py.
 * Anchors tie a spoken word to a capture event, so re-capturing keeps picture and voice together.
 * Zooms are eased and used on about half the shots; the rest hold wide on purpose.
 */
export const demoSpec: DemoSpec = {
  // Isaac's iPhone recording (take 1, 53.5 s). To swap in a re-recording: put it in public/phone/, change `file`,
  // and re-pick the cut points below (recording seconds; rate 2 = double speed). Set file: undefined for the placeholder.
  phone: {
    file: 'phone/take1.mp4',
    // typing sped up so the keyboard is on screen ~4 s, then the sent bubble and "Checking who is pushing that"
    open: [{from: 1.2, to: 9.4, rate: 2}, {from: 9.8, to: 13.2}],
    // the reply bubble arriving; the card is shown as its own cutaway because it did not arrive in this take
    answer: [{from: 17.8, to: 26.0}],
    // the numbered menu; he sends "1" and the narratives reply lands; then a short glimpse of the mobile claim view.
    // The clip is cut at 42.1 s: after that the old table rows ("5% across the whole story", Trump 11%) scroll in.
    answer2: [{from: 33.4, to: 37.0}, {from: 41.0, to: 42.1}],
  },
  music: {file: 'music/bed.mp3', underVo: 0.05, gap: 0.126, fadeIn: 2.5, fadeOut: 3.5},
  segments: [
    {kind: 'phone', id: 's01-phone-open', slot: 'open', vo: {id: 'd01-open', delay: 0.5}, dissolve: 0},
    {
      kind: 'screen', id: 's02-flood', capture: 'capture/flood', from: 'mark:story1', fromOffset: 0.15, to: 'mark:end',
      vo: {id: 'd02-flood', delay: 0.5},
      zooms: [{at: 'mark:replay-run', offset: 0.5, ramp: 2.0, hold: 6.5, scale: 1.22, target: 'focus:replay'}],
    },
    {kind: 'title', id: 's03-title', title: 'Headcount', subtitle: 'Who is pushing this story?', meta: 'HackPrinceton 2026', seconds: 2.7, tone: 'paper', gap: 0.2},
    {kind: 'phone', id: 's04a-phone-answer', slot: 'answer', vo: {id: 'd03a-came', delay: 0.6}, gap: 0.2},
    {kind: 'card', id: 's04b-card', src: 'card/claim-b61ff2f2ead5.png', seconds: 4.6, vo: {id: 'd03b-card', delay: 0.5}, gap: 0.3},
    {kind: 'phone', id: 's04c-phone-menu', slot: 'answer2', vo: {id: 'd03c-menu', delay: 0.4}, gap: 0.3},
    {
      kind: 'screen', id: 's05a-claim-type', capture: 'capture/claim', from: 'move:0', fromOffset: -0.4, to: 'mark:result', toOffset: 3.0,
      vo: {id: 'd04a-type', anchor: {word: 'Type', at: 'type:0', offset: -0.05}},
      speed: [
        {from: 'type:0', to: 'typeend:0', rate: 2.6, label: ''},
        {from: 'typeend:0', to: 'click:1', rate: 3, label: ''},
        {from: 'click:1', to: 'mark:result', toOffset: -0.2, rate: 3.5, label: ''},
      ],
      zooms: [
        {at: 'type:0', offset: -0.2, ramp: 1.1, hold: 1.9, scale: 1.4, target: 'focus:form'},
        {at: 'mark:result', offset: 0.3, ramp: 1.1, hold: 1.5, scale: 1.55, target: 'focus:headline'},
      ],
    },
    {
      kind: 'screen', id: 's05b-claim-sorter', capture: 'capture/claim', from: 'mark:scroll-start', fromOffset: 0.4, to: 'mark:end', toOffset: -0.4,
      vo: {id: 'd04b-dots', anchor: {word: 'narratives', at: 'mark:step-2', offset: 0.1}},
      speed: [
        {from: 'mark:sorter', fromOffset: 0.2, to: 'click:2', rate: 2.2, label: ''},
        {from: 'mark:step-1', fromOffset: 0.6, to: 'click:3', rate: 2.0, label: ''},
      ],
      zooms: [{at: 'mark:sorter', offset: 0.1, ramp: 1.4, hold: 7.0, scale: 1.3, target: 'focus:sorter'}],
      gap: 0.25, dissolve: 0,
    },
    {
      kind: 'screen', id: 's06-story', capture: 'capture/story23', from: 'mark:story2', fromOffset: 0.0, to: 'mark:end',
      vo: {id: 'd05-story', anchor: {word: 'Jokes', at: 'mark:story3', offset: 0.4}},
      // chapter 3 is held slowly under the long line; the zoom stays on the lower rows (Defending Huang, Jokes and memes)
      // so the 7.7% top row, whose interval overlaps the baseline, is never what the viewer reads while the voice speaks
      speed: [
        {from: 'mark:story2', fromOffset: 3.0, to: 'mark:to-ch3', rate: 5, label: ''},
        {from: 'mark:story3', fromOffset: 0.0, to: 'mark:end', rate: 0.65, label: ''},
      ],
      zooms: [
        {at: 'mark:story2', offset: 0.6, ramp: 1.4, hold: 2.5, scale: 1.5, target: 'focus:est'},
        {at: 'mark:story3', offset: 0.1, ramp: 1.2, hold: 14.0, scale: 1.45, target: 'focus:rows-low'},
      ],
    },
    {
      kind: 'screen', id: 's07-news', capture: 'capture/news', from: 'mark:story4', to: 'mark:end',
      vo: {id: 'd06-news', delay: 0.5},
      zooms: [{at: 'mark:story4', offset: 1.4, ramp: 1.5, hold: 8.5, scale: 1.8, target: 'focus:hedge'}],
    },
    {
      kind: 'screen', id: 's08-live', capture: 'capture/live', from: 'mark:home', fromOffset: 0.3, to: 'mark:result', toOffset: 0.5,
      vo: {id: 'd07-live', anchor: {word: 'Any', at: 'click:0', offset: 0.25}},
      speed: [
        {from: 'type:0', to: 'typeend:0', rate: 2.2, label: ''},
        {from: 'typeend:0', to: 'click:1', rate: 3, label: ''},
        // the real wait for a story that is not in the archive; the badge says so
        {from: 'mark:progress', fromOffset: 1.6, to: 'mark:result', toOffset: -1.2, rate: 12, label: 'Sped up 12x'},
      ],
      zooms: [{at: 'mark:progress', offset: 0.5, ramp: 1.2, hold: 4.0, scale: 1.5, target: 'focus:steps'}],
    },
    {
      kind: 'screen', id: 's09-method', capture: 'capture/method', from: 'mark:story6', to: 'mark:end',
      vo: {id: 'd08-method', delay: 0.5},
      zooms: [],
    },
    {
      kind: 'screen', id: 's10-game', capture: 'capture/challenge', from: 'mark:challenge', to: 'mark:end',
      vo: {id: 'd09-game', delay: 0.3},
      zooms: [],
    },
    {
      kind: 'title', id: 's11-close', title: 'Volume is not consensus.', subtitle: 'Headcount', meta: 'demoyk.com', seconds: 4.6, tone: 'ink',
      vo: {id: 'd10-close', delay: 0.7}, captions: false, gap: 0.5,
    },
  ],
};
