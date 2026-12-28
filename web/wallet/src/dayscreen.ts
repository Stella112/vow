// "Read my day": what happened, what was spent and what is left, said in the order that is easiest to hear.
import { config, knownIn, money, readBook, readRecords } from "./chain.ts";
import { PARTLY, dayName, midnight, tellDay, wholeDays } from "./day.ts";
import { balanceText } from "./more.ts";
import { hush, pace } from "./speech.ts";
import { announce, button, earOnly, el, hidden, lines, reader, show, stops, talk, why, type Saved } from "./ui.ts";

const NORMAL = 0.95, SLOW = 0.7;

export function myDay(me: Saved, home: () => void) {
  const ear = earOnly();
  const leave = button("Back to my wallet", home);
  const ask = ear ? "Are your earphones in? VOW cannot check that. Everybody near you can hear your payments if they are not."
    : "Your balance is hidden. Your day would show it, and your payments too.";
  if (!hidden()) return void read(me, home, false);
  show(ear ? "Your earphones" : "Read my day", el("p", {}, ask),
    button(ear ? "They are in. Read my day" : "Show my day this once", () => void read(me, home, ear), true), leave);
  announce(ask);
}

/** With `ear`, no payment and no amount appears on the screen. */
async function read(me: Saved, home: () => void, ear: boolean) {
  const words = "Reading the last 7 days from Stellar. This can take 20 seconds or more.";
  const note = el("p", {}, words);
  const here = show("Reading your days", note, button("Back to my wallet", home));
  announce(words);
  try {
    const [m, book] = await Promise.all([money(me.wallet), readBook(me.wallet)]);
    const records = await readRecords(me.wallet, [...book.coins.keys()], (done, of) => { note.textContent = `${words} ${done} of ${of} parts are read.`; });
    if (!here()) return;
    const [now, known, left] = [Date.now(), knownIn(book), balanceText(m)];
    const days = wholeDays(now, records.since);

    const open = (day: number) => {
      const { short, items } = tellDay(day, now, records, known, stops(me.wallet), left);
      const title = dayName(day, now);
      let [last, next] = [`${title}. ${short}`, 0];
      const say = (text: string) => { last = text; talk(text, ear); };
      const each = button("Tell me each one", () => {
        const item = items[next]!;
        say(`${next + 1} of ${items.length}. ${item.text}`);
        next = (next + 1) % items.length;
        each.textContent = next ? "Next" : "Tell me each one again";
      });
      const slower = button(pace.rate === SLOW ? "Normal speed" : "Slower", () => {
        if (reader.checked) return announce("Your screen reader has its own speed.");
        pace.rate = pace.rate === SLOW ? NORMAL : SLOW;
        slower.textContent = pace.rate === SLOW ? "Normal speed" : "Slower";
        talk(last, ear);
      });
      const before = days[days.indexOf(day) + 1];
      const quiet = "Your day is only for your earphones.";
      show(title, el("p", { className: records.whole ? "sentence small" : "sentence small alarm" }, ...lines(ear ? quiet : short)),
        button("Hear this day", () => say(`${title}. ${short}`), true),
        el("div", { className: "pair" }, ...(items.length ? [each] : []), button("Repeat", () => talk(last, ear)), slower, button("Stop talking", hush)),
        el("div", { className: "pair" }, ...(before === undefined ? [] : [button(before === midnight(now, -1) ? "Yesterday" : "The day before", () => open(before))]), button("Choose a day", choose)),
        button("Back to my wallet", home),
        ...(ear || !items.length ? [] : [el("h2", {}, "Each one"), el("ol", { className: "steps day" }, ...items.map((i) => el("li", {}, el("span", {}, i.text),
          ...(i.tx ? [el("a", { className: "plain", href: config.explorer + i.tx, target: "_blank", rel: "noopener" }, "Open the Stellar record (new tab)")] : []))))]));
      announce(ear ? quiet : short);
    };
    const choose = () => {
      const about = "Stellar's free server keeps these records for about 7 days. Only days it knows from their first minute are here.";
      show("Choose a day", el("p", {}, about), ...days.map((d) => button(dayName(d, now), () => open(d))), button("Back to my wallet", home));
      announce(about);
    };
    if (days.length) return open(days[0]!);
    show("Read my day", el("p", { className: "alarm" }, PARTLY), button("Back to my wallet", home, true));
    announce(PARTLY);
  } catch (error) {
    if (!here()) return;
    const text = `Your day could not be read. ${why(error)}`;
    show("Read my day", el("p", { className: "alarm" }, text), button("Try again", () => void read(me, home, ear), true), button("Back to my wallet", home));
    announce(text);
  }
}
