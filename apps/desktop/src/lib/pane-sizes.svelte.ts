/**
 * The sizes of the operator window's panes, set by dragging the dividers
 * between them (`PaneDivider.svelte`). Remembered on this computer, like the
 * appearance: a laptop and the church's desktop want different ones.
 *
 * A size never set is `null`, and the window's own layout decides it. The
 * layout (`Operator.svelte`) also has the last word on a remembered size: in
 * a window since made smaller, every pane keeps at least its smallest size.
 */

/** What a divider changes. */
export type PaneSize = "schedule" | "preview" | "library";

export interface PaneSizes {
  /** The schedule's width, in pixels. */
  schedule: number | null;
  /** The preview's share of the width it has with the live pane (0 to 1). */
  preview: number | null;
  /** The library's height, in pixels. */
  library: number | null;
}

/** The smallest usable sizes, in pixels. `Operator.svelte` has them too. */
export const SMALLEST = {
  /** The schedule's width. */
  schedule: 200,
  /** The width of the preview, and of the live pane. */
  slides: 280,
  /** The height of the preview and live panes. */
  slidesHeight: 240,
  /** The library's height. */
  library: 180,
};

/** Where the panes are, in pixels from the window's top left corner. */
export interface PaneEdges {
  /** The schedule's left edge. */
  left: number;
  /** The preview's left edge. */
  previewLeft: number;
  /** The live pane's right edge. */
  right: number;
  /** The top of the schedule, preview and live panes. */
  top: number;
  /** The library's bottom edge. */
  bottom: number;
}

const STORAGE_KEY = "simpleworship.panes";

/** `value` from `least` to `most`; `least` if there is no room for both. */
function within(value: number, least: number, most: number): number {
  return Math.max(least, Math.min(most, value));
}

/**
 * The size a divider gives when dragged to `x`, `y`, keeping every pane at
 * least its smallest size.
 */
export function sizeAt(size: PaneSize, x: number, y: number, edges: PaneEdges): number {
  const { left, previewLeft, right, top, bottom } = edges;
  switch (size) {
    case "schedule": {
      const most = right - left - 2 * SMALLEST.slides;
      return Math.round(within(x - left, SMALLEST.schedule, most));
    }
    case "preview": {
      const width = right - previewLeft;
      if (width <= 2 * SMALLEST.slides) return 0.5;
      const least = SMALLEST.slides / width;
      return within((x - previewLeft) / width, least, 1 - least);
    }
    case "library": {
      const most = bottom - top - SMALLEST.slidesHeight;
      return Math.round(within(bottom - y, SMALLEST.library, most));
    }
  }
}

/** Reads remembered sizes, leaving out anything that is not one. */
export function readSizes(text: string | null): PaneSizes {
  const sizes: PaneSizes = { schedule: null, preview: null, library: null };
  if (!text) return sizes;
  try {
    const saved = JSON.parse(text);
    const number = (value: unknown, least: number, most: number) =>
      typeof value === "number" && value >= least && value <= most ? value : null;
    sizes.schedule = number(saved?.schedule, SMALLEST.schedule, 10_000);
    sizes.preview = number(saved?.preview, 0.05, 0.95);
    sizes.library = number(saved?.library, SMALLEST.library, 10_000);
  } catch {
    // Not readable: the usual sizes.
  }
  return sizes;
}

function stored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

class PaneSizesStore {
  /** The sizes chosen. */
  chosen: PaneSizes = $state(readSizes(stored()));

  /** The sizes as CSS variables, only those chosen (see `Operator.svelte`). */
  get style(): string {
    const { schedule, preview, library } = this.chosen;
    const variables = [
      schedule !== null && `--schedule-width: ${schedule}px`,
      preview !== null && `--preview-share: ${preview * 100}fr`,
      preview !== null && `--live-share: ${(1 - preview) * 100}fr`,
      library !== null && `--library-height: ${library}px`,
    ];
    return variables.filter(Boolean).join("; ");
  }

  /** Changes a size while a divider moves; {@link save} remembers it. */
  set(size: PaneSize, value: number | null): void {
    this.chosen[size] = value;
  }

  /** Remembers the sizes on this computer. */
  save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.chosen));
    } catch {
      // Not remembered, but used for now.
    }
  }

  /** Back to the usual size. */
  reset(size: PaneSize): void {
    this.set(size, null);
    this.save();
  }
}

export const paneSizes = new PaneSizesStore();
