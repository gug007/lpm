// Where a clip has sound in it, measured over 10 ms windows: when the voice
// starts and stops — an engine pads a clip with silence no word is spoken in —
// and the pauses in between, which land where the text has a comma or a stop.

export interface ClipSound {
  /** Seconds where the voice starts and stops. */
  span: [number, number];
  /** Silences inside the span at least `MIN_PAUSE` long, as [start, end] seconds. */
  pauses: [number, number][];
}

const WINDOW = 0.01;
const MIN_PAUSE = 0.12;
// Relative to the loudest window: breath and room noise stay under it.
const FLOOR = 0.05;
const EDGE = 0.03;

export function clipSound(samples: Float32Array, rate: number): ClipSound {
  const length = samples.length / rate;
  const size = Math.max(1, Math.round(rate * WINDOW));
  const levels: number[] = [];
  for (let i = 0; i < samples.length; i += size) {
    let sum = 0;
    const end = Math.min(samples.length, i + size);
    for (let j = i; j < end; j++) sum += samples[j] * samples[j];
    levels.push(Math.sqrt(sum / (end - i)));
  }
  const top = levels.reduce((a, b) => Math.max(a, b), 0);
  if (top === 0) return { span: [0, length], pauses: [] };
  const loud = levels.map((level) => level >= top * FLOOR);
  const first = loud.indexOf(true);
  const last = loud.lastIndexOf(true);
  const pauses: [number, number][] = [];
  for (let i = first; i <= last; i++) {
    if (loud[i]) continue;
    let j = i;
    while (!loud[j]) j++;
    if ((j - i) * WINDOW >= MIN_PAUSE) pauses.push([(i * size) / rate, (j * size) / rate]);
    i = j;
  }
  return {
    span: [Math.max(0, (first * size) / rate - EDGE), Math.min(length, ((last + 1) * size) / rate + EDGE)],
    pauses,
  };
}
