// Tells a take its microphone gives nothing at all: muted, or the wrong one.
// Only until the first sound. Later silence is somebody thinking, as
// VoiceToText's own microphone test has it.
const SILENT_AFTER_MS = 4000;

export function watchForSound(onSilent: (silent: boolean) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let silent = false;
  let listening = false;
  const stop = () => {
    clearTimeout(timer);
    listening = false;
    silent = false;
  };
  return {
    start: () => {
      stop();
      listening = true;
      timer = setTimeout(() => {
        silent = true;
        onSilent(true);
      }, SILENT_AFTER_MS);
    },
    heard: () => {
      if (!listening) return;
      const was = silent;
      stop();
      if (was) onSilent(false);
    },
    stop,
  };
}
