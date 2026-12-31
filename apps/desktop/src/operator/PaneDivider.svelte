<!--
  A divider between two panes of the operator window: drag it to resize
  them, double-click it for the usual size. With the keyboard: Tab to it,
  then the arrow keys, or Home for the usual size.

  It lies over the line between the panes, in the grid area of the pane it
  is an edge of.
-->
<script lang="ts">
  import { type MessageKey, t } from "../lib/i18n/i18n.svelte.ts";
  import { type PaneEdges, type PaneSize, paneSizes, sizeAt } from "../lib/pane-sizes.svelte.ts";

  let { size }: { size: PaneSize } = $props();

  const LABELS: Record<PaneSize, MessageKey> = {
    schedule: "divider.schedule",
    preview: "divider.preview",
    library: "divider.library",
  };
  /** How far one press of an arrow key moves it, in pixels. */
  const STEP = 16;

  let windowWidth = $state(0);
  let windowHeight = $state(0);
  /** The pane's size for screen readers: how much of the window it has, or
   *  the preview's share, in percent. The usual sizes as in `Operator.svelte`. */
  const percent = $derived.by(() => {
    const { schedule, preview, library } = paneSizes.chosen;
    if (size === "preview") return (preview ?? 0.5) * 100;
    if (size === "schedule") return ((schedule ?? 240) / (windowWidth || 1)) * 100;
    const usual = Math.max(220, windowHeight * 0.34);
    return ((library ?? usual) / (windowHeight || 1)) * 100;
  });

  let divider: HTMLElement;
  let dragging = $state(false);
  /** From the pointer to the middle of the divider, so it does not jump. */
  let grip = { x: 0, y: 0 };

  /** Where the panes are now. */
  function edges(): PaneEdges {
    const area = (name: string) =>
      divider.parentElement?.querySelector(`:scope > .${name}`)?.getBoundingClientRect() ??
      new DOMRect();
    const schedule = area("schedule");
    return {
      left: schedule.left,
      top: schedule.top,
      previewLeft: area("preview").left,
      right: area("live").right,
      bottom: area("library").bottom,
    };
  }

  /** The middle of the divider: the line between the panes. */
  function middle() {
    const box = divider.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  function moveTo(x: number, y: number) {
    paneSizes.set(size, sizeAt(size, x, y, edges()));
  }

  function startDrag(event: PointerEvent) {
    if (event.button !== 0) return;
    // Not focused by the mouse: the arrow keys must go on changing slides.
    event.preventDefault();
    divider.setPointerCapture(event.pointerId);
    const line = middle();
    grip = { x: line.x - event.clientX, y: line.y - event.clientY };
    dragging = true;
  }

  function drag(event: PointerEvent) {
    if (dragging) moveTo(event.clientX + grip.x, event.clientY + grip.y);
  }

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    paneSizes.save();
  }

  function handleKeys(event: KeyboardEvent) {
    const moves: Record<string, [number, number]> =
      size === "library"
        ? { ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }
        : { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0] };
    const move = moves[event.key];
    if (event.key === "Home") {
      paneSizes.reset(size);
    } else if (move) {
      const line = middle();
      moveTo(line.x + move[0], line.y + move[1]);
      paneSizes.save();
    } else {
      return;
    }
    event.preventDefault(); // Not also the next slide.
  }
</script>

<svelte:window bind:innerWidth={windowWidth} bind:innerHeight={windowHeight} />

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<!-- biome-ignore lint/a11y/useSemanticElements: an <hr> only separates; this one is also dragged -->
<div
  bind:this={divider}
  class="divider {size}"
  class:dragging
  role="separator"
  aria-orientation={size === "library" ? "horizontal" : "vertical"}
  aria-label={t(LABELS[size])}
  aria-valuenow={Math.round(percent)}
  title={t("divider.hint")}
  tabindex="0"
  onpointerdown={startDrag}
  onpointermove={drag}
  onpointerup={endDrag}
  onlostpointercapture={endDrag}
  ondblclick={() => paneSizes.reset(size)}
  onkeydown={handleKeys}
></div>

<style>
  .divider {
    /* Over the panes, under the toolbar's panels (10). */
    z-index: 5;
    touch-action: none;
  }

  .divider.schedule,
  .divider.preview {
    justify-self: end;
    width: 7px;
    margin-right: -4px;
    cursor: col-resize;
  }

  .divider.schedule {
    grid-area: schedule;
  }

  .divider.preview {
    grid-area: preview;
  }

  .divider.library {
    grid-area: library;
    align-self: start;
    height: 7px;
    margin-top: -4px;
    cursor: row-resize;
  }

  .divider:hover,
  .divider.dragging,
  .divider:focus-visible {
    background: var(--sw-accent);
    outline: none;
  }
</style>
