// Product palette (web/app/src/styles/tokens.css). Magenta is reserved for "likely automated": the film never uses it.
export const C = {
  paper: '#ECEEE7',
  card: '#F9FAF6',
  ink: '#111814',
  cap: '#56615A',
  rule: '#CBD1C4',
  band: '#10261F',
  bandInk: '#EEF1E9',
  bandCap: '#A3B3A9',
};
export const SANS = '"Schibsted Grotesk Variable", "Helvetica Neue", Arial, sans-serif';
export const MONO = '"Fragment Mono", ui-monospace, Menlo, monospace';
// exponential ease-out, same family as the product's --ease
export const EASE_OUT = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 4);
