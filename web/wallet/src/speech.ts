// Our own voice. Always started by a tap. If it fails, nothing is blocked and nothing is approved.
export function hush(): void {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

export function speak(text: string, failed: () => void): void {
  if (!("speechSynthesis" in window)) return failed();
  hush();
  const words = new SpeechSynthesisUtterance(text);
  words.lang = "en-GB";
  words.rate = 0.95;
  words.onerror = (e) => {
    if (e.error !== "canceled" && e.error !== "interrupted") failed();
  };
  speechSynthesis.speak(words);
}
