const MAX = 120;
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** The sentence of `block` that contains `selection`, at most 120 chars; "" when the selection is not in it. */
export function sentenceAround(block: string, selection: string): string {
  const text = squash(block);
  const sel = squash(selection);
  const at = sel ? text.indexOf(sel) : -1;
  if (at < 0) return "";

  const before = text.slice(0, at);
  const start =
    Math.max(
      before.lastIndexOf(". "),
      before.lastIndexOf("! "),
      before.lastIndexOf("? "),
    ) + 1;
  const after = text.slice(at + sel.length);
  const stop = after.search(/[.!?](\s|$)/);
  const end = stop < 0 ? text.length : at + sel.length + stop + 1;

  const sentence = text.slice(start, end).trim();
  if (sentence.length <= MAX) return sentence;
  // shortcut: a long sentence is cut around the selection by characters, not at word edges; fine for a hint.
  const from = Math.max(
    0,
    text.indexOf(sentence) +
      sentence.indexOf(sel) -
      Math.floor((MAX - sel.length) / 2),
  );
  return text.slice(from, from + MAX).trim();
}
