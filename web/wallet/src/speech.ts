// Our own voice. Always started by a tap. If it fails, nothing is blocked and nothing is approved.
type Voice = Pick<SpeechSynthesisVoice, "name" | "lang" | "localService">;

/** The most natural English voice here: a Nigerian one first, then other African ones, then any natural one. */
export function bestVoice<V extends Voice>(voices: V[]): V | null {
  const score = ({ name, lang }: V) => {
    const where = lang.replace("_", "-").toLowerCase();
    if (!where.startsWith("en")) return -1;
    const natural = /natural|neural|premium|enhanced|siri/i.test(name) ? 4 : 0;
    return natural + (where === "en-ng" ? 10 : /^en-(gh|ke|tz|za)$/.test(where) ? 2 : where === "en-gb" ? 1 : 0);
  };
  return voices.map((v) => [score(v), v] as const).filter(([n]) => n >= 0).sort((a, b) => b[0] - a[0])[0]?.[1] ?? null;
}

// Browsers load the list late, so ask for it at once.
if ("window" in globalThis && "speechSynthesis" in window) speechSynthesis.getVoices();

/** The sound line at the top. It is only decoration: the words say the same. */
let quiet = true;
let stopped = false;
function draw() {
  document.documentElement.dataset.line = stopped ? "stopped" : quiet ? "" : "speaking";
}
/** Flat when a payment was stopped, until the next screen. */
export function flatLine(flat: boolean) {
  stopped = flat;
  draw();
}

export function hush(): void {
  quiet = true;
  draw();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

/** 0.95 is our normal speed. */
export const pace = { rate: 0.95 };

export function speak(text: string, failed: () => void): void {
  if (!("speechSynthesis" in window)) return failed();
  hush();
  const voices = speechSynthesis.getVoices();
  const say = (voice: SpeechSynthesisVoice | null, otherwise: () => void) => {
    const words = new SpeechSynthesisUtterance(text);
    words.voice = voice;
    words.lang = voice?.lang ?? "en-GB";
    words.rate = pace.rate;
    words.onstart = () => { quiet = false; draw(); };
    words.onend = () => { quiet = true; draw(); };
    words.onerror = (e) => {
      quiet = true;
      draw();
      if (e.error !== "canceled" && e.error !== "interrupted") otherwise();
    };
    speechSynthesis.speak(words);
  };
  // The best voices need the internet. Without it, the device's own voice still speaks.
  say(bestVoice(voices), () => say(bestVoice(voices.filter((v) => v.localService)), failed));
}
