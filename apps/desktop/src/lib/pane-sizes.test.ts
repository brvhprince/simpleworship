// The operator window's dividers: how far they move, and what is remembered.
import { describe, expect, it } from "vitest";
import { type PaneEdges, readSizes, SMALLEST, sizeAt } from "./pane-sizes.svelte.ts";

/** A 1440 × 900 window with the usual sizes. */
const edges: PaneEdges = { left: 0, previewLeft: 240, right: 1440, top: 50, bottom: 850 };

describe("sizeAt", () => {
  it("follows the pointer", () => {
    expect(sizeAt("schedule", 320, 0, edges)).toBe(320);
    expect(sizeAt("preview", 840, 0, edges)).toBe(0.5);
    expect(sizeAt("preview", 1080, 0, edges)).toBeCloseTo(0.7);
    expect(sizeAt("library", 0, 450, edges)).toBe(400);
  });

  it("keeps every pane its smallest size", () => {
    expect(sizeAt("schedule", 10, 0, edges)).toBe(SMALLEST.schedule);
    expect(sizeAt("schedule", 1400, 0, edges)).toBe(1440 - 2 * SMALLEST.slides);
    expect(sizeAt("preview", 0, 0, edges) * 1200).toBeCloseTo(SMALLEST.slides);
    expect(sizeAt("preview", 1440, 0, edges) * 1200).toBeCloseTo(1200 - SMALLEST.slides);
    expect(sizeAt("library", 0, 0, edges)).toBe(800 - SMALLEST.slidesHeight);
    expect(sizeAt("library", 0, 900, edges)).toBe(SMALLEST.library);
  });

  it("shares the width equally when there is no room to choose", () => {
    expect(sizeAt("preview", 700, 0, { ...edges, previewLeft: 940 })).toBe(0.5);
  });
});

describe("readSizes", () => {
  const usual = { schedule: null, preview: null, library: null };

  it("reads what was remembered", () => {
    const sizes = { schedule: 300, preview: 0.4, library: null };
    expect(readSizes(JSON.stringify(sizes))).toEqual(sizes);
  });

  it("ignores what is missing, unreadable or impossible", () => {
    expect(readSizes(null)).toEqual(usual);
    expect(readSizes("{")).toEqual(usual);
    expect(readSizes("null")).toEqual(usual);
    expect(readSizes('{"schedule":"300","preview":2,"library":5}')).toEqual(usual);
  });
});
