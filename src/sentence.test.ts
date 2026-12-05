import { describe, expect, it } from "vitest";
import { sentenceAround } from "./sentence";

describe("sentenceAround", () => {
  it("returns the sentence holding the selection", () => {
    const block = "First one. She decided to take off her coat! Last one.";
    expect(sentenceAround(block, "take off")).toBe(
      "She decided to take off her coat!",
    );
  });
  it("collapses whitespace in both texts", () => {
    expect(sentenceAround("A  b\n c d.", "b  c")).toBe("A b c d.");
  });
  it("is empty when the selection is missing", () => {
    expect(sentenceAround("Nothing here.", "absent")).toBe("");
    expect(sentenceAround("Text", "")).toBe("");
  });
  it("keeps long sentences within 120 chars and around the selection", () => {
    const block = `${"word ".repeat(60)}TARGET${" word".repeat(60)}.`;
    const out = sentenceAround(block, "TARGET");
    expect(out.length).toBeLessThanOrEqual(120);
    expect(out).toContain("TARGET");
  });
});
