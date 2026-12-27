// Stellar's free public server is sometimes too busy or loses a connection.
// Only for things that are safe to repeat: reading, dry runs, and sending the very same signed
// transaction, which Stellar can only count once.
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gives up on an answer that never comes. */
export const inTime = <T>(answer: Promise<T>, ms = 12_000): Promise<T> =>
  Promise.race([answer, pause(ms).then((): never => { throw new Error("no answer in time"); })]);

export async function again<T>(ask: () => Promise<T>, wait = 700): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await inTime(ask());
      const error = (answer as { error?: unknown } | null)?.error;
      if (typeof error === "string" && error.includes("queue full")) throw new Error(error);
      return answer;
    } catch (error) {
      if (attempt === 4) throw error;
      await pause(wait * attempt);
    }
  }
}
