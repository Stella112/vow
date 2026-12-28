// Names that sound alike. The wallet contract refuses the very same name twice. This warns about nearly the same.

/** Roughly how a name sounds: spellings that are often said the same way become one. */
function sound(name: string): string {
  return name.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")
    .replace(/ph/g, "f").replace(/ck|q|c(?![eiyh])/g, "k").replace(/c(?=[eiy])|z/g, "s").replace(/x/g, "ks").replace(/y|ee|ea/g, "i").replace(/oo|ou/g, "u")
    .replace(/(?<=[a-z])h/g, "").replace(/(.)\1+/g, "$1");
}

/** How many letters must be added, dropped, changed or swapped with a neighbour. */
function apart(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
  }
  return d[a.length]![b.length]!;
}

/** The first known name that could be mistaken for this one. */
export function soundsLike(name: string, known: string[]): string | undefined {
  const mine = sound(name);
  return known.find((k) => {
    const theirs = sound(k);
    const long = Math.min(mine.length, theirs.length);
    return apart(mine, theirs) <= (long >= 7 ? 2 : long >= 3 ? 1 : 0);
  });
}
