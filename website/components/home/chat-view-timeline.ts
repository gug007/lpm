import { CHAT_TURNS } from "@/components/home/chat-view-data";

export type Spot = "rest" | "chat" | "composer";
export type ChatLayer = "away" | "lifted" | "down";

export type Frame = {
  step: number;
  termDraft: string;
  chatDraft: string;
  // How far each turn has got: -1 not asked, 0 the prompt, then one per step
  // and the reply.
  turn1: number;
  turn2: number;
  busy: boolean;
  tilt: boolean;
  chat: ChatLayer;
  tags: boolean;
  pointer: Spot;
  pointerOn: boolean;
  tip: boolean;
  focus: boolean;
  // The event the latest click happened on, for the ring under the pointer.
  click: number;
  // Cut straight to this frame instead of easing into it.
  snap: boolean;
  fade: boolean;
};

const START: Frame = {
  step: 0,
  termDraft: "",
  chatDraft: "",
  turn1: -1,
  turn2: -1,
  busy: false,
  tilt: false,
  chat: "away",
  tags: false,
  pointer: "rest",
  pointerOn: false,
  tip: false,
  focus: false,
  click: -1,
  snap: true,
  fade: false,
};

const TYPE_MS = 36;
const FADE_MS = 450;

// The story, one event per change: a prompt typed and sent in the terminal,
// the pointer clicking Chat, the chat lifting off the terminal as a second
// layer of the same session and settling over it, then a second prompt typed
// and sent from the chat.
function build() {
  const times: number[] = [0];
  const frames: Frame[] = [START];
  const starts: number[] = [0];
  const stills: number[] = [];
  let t = 0;
  const at = (wait: number, patch: Partial<Frame>) => {
    t += wait;
    times.push(t);
    frames.push({ ...frames[frames.length - 1], snap: false, ...patch });
  };
  const type = (key: "termDraft" | "chatDraft", text: string, wait: number) => {
    for (let i = 1; i <= text.length; i += 1) {
      at(i === 1 ? wait : TYPE_MS, { [key]: text.slice(0, i) });
    }
  };
  // A turn's steps finish one by one, then its reply lands.
  const answer = (key: "turn1" | "turn2", steps: number) => {
    for (let i = 1; i <= steps + 1; i += 1) {
      at(i === 1 ? 900 : 650, { [key]: i, busy: i <= steps });
    }
  };
  const mark = () => starts.push(frames.length - 1);
  const still = () => stills.push(frames.length - 1);
  const click = () => frames.length;

  type("termDraft", CHAT_TURNS[0].prompt, 700);
  at(500, { termDraft: "", turn1: 0, busy: true });
  answer("turn1", CHAT_TURNS[0].steps.length);
  still();

  at(800, { step: 1, pointerOn: true });
  mark();
  at(250, { pointer: "chat" });
  at(950, { tip: true });
  still();
  at(700, { tip: false, click: click() });

  at(350, { step: 2, pointerOn: false, tilt: true, chat: "lifted", tags: true });
  mark();
  still();
  at(1500, { chat: "down" });
  at(1300, { tilt: false, tags: false });

  at(1300, { step: 3, pointer: "composer", pointerOn: true });
  mark();
  at(950, { click: click(), focus: true });
  type("chatDraft", CHAT_TURNS[1].prompt, 350);
  at(500, { chatDraft: "", turn2: 0, busy: true, focus: false, pointerOn: false });
  answer("turn2", CHAT_TURNS[1].steps.length);
  still();
  at(3200, { fade: true });

  const end = t + FADE_MS;
  const startTimes = starts.map((i) => times[i]);
  const stepMs = startTimes.map((s, i) => (startTimes[i + 1] ?? end) - s);
  return { times, frames, starts, stills, stepMs, end };
}

export const TIMELINE = build();

export const RIPPLE_MS = 600;
