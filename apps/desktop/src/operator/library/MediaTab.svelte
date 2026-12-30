<!--
  @component
  The media library: images and videos for backgrounds, the logo, and
  schedule items, sound files for background music, and the cameras
  connected to this computer (see `CamerasStrip`).

  - Import… copies files into the library (videos can take a moment).
  - Click to select, double-click to preview, drag onto the schedule.
  - Delete asks to delete what is picked.
  - ⌘/Ctrl-click or Shift-click to pick several; dragging them onto the
    schedule (or "Add as Slideshow") makes one slideshow item.
  - "Set as Logo" makes the selected image or video what the Logo button
    shows (a video plays on a loop, without sound).
  - Sound plays in the music bar at the bottom of the window ("Play"), or
    goes in the schedule as background music.
-->
<script lang="ts">
  import type { MediaItem, MediaScaling } from "@simpleworship/protocol";
  import { getMediaUrls } from "@simpleworship/renderer";
  import { Button } from "@simpleworship/ui";
  import { open } from "@tauri-apps/plugin-dialog";
  import { SvelteSet } from "svelte/reactivity";
  import {
    addMediaToSchedule,
    addPlaylistToSchedule,
    addSlideshowToSchedule,
    deleteMedia,
    renameMedia,
    setLogo,
    setMediaScaling,
    showMediaInPreview,
  } from "../../lib/api.ts";
  import { showContextMenu } from "../../lib/context-menu.ts";
  import { deleteKey } from "../../lib/delete-key.ts";
  import { MEDIA_DRAG_TYPE } from "../../lib/drag.ts";
  import { engine } from "../../lib/engine.svelte.ts";
  import { formatBytes, formatDuration } from "../../lib/format.ts";
  import { t } from "../../lib/i18n/i18n.svelte.ts";
  import { link } from "../../lib/link.svelte.ts";
  import { media } from "../../lib/media.svelte.ts";
  import { prompts } from "../../lib/prompts.svelte.ts";
  import CamerasStrip from "./CamerasStrip.svelte";

  const MEDIA_FILTERS = [
    {
      name: t("media.filesFilter"),
      extensions: [
        ...["png", "jpg", "jpeg", "gif", "webp", "bmp", "avif"],
        ...["mp4", "m4v", "mov", "webm"],
        ...["mp3", "m4a", "aac", "wav", "ogg", "oga", "flac"],
      ],
    },
  ];

  type Filter = "all" | "image" | "video" | "audio" | "camera";

  const urls = getMediaUrls();
  let filter = $state<Filter>("all");
  let searchQuery = $state("");
  /** The item last clicked, where a Shift-click range starts (see `selected`). */
  let selectedId: string | null = $state(null);
  /** Every picked item (more than one with ⌘/Ctrl- or Shift-click). */
  const picked = new SvelteSet<string>();

  const shown = $derived(
    filter === "camera"
      ? []
      : media.list
          .filter((item) => filter === "all" || item.kind === filter)
          .filter(
            (item) =>
              !searchQuery.trim() ||
              item.name.toLowerCase().includes(searchQuery.trim().toLowerCase()),
          ),
  );
  /** The picked items, in the order they are shown. */
  const pickedItems = $derived(shown.filter((item) => picked.has(item.id)));
  /**
   * The item the single-item buttons and the Delete key act on: always one
   * that is highlighted. The item last clicked is not, if that ⌘/Ctrl-click
   * took it out of the picked ones or a search has hidden it since.
   */
  const selected = $derived(
    pickedItems.find((item) => item.id === selectedId) ?? pickedItems[0] ?? null,
  );
  const logoId = $derived(engine.output?.logo?.media.id ?? null);

  async function chooseAndImport() {
    const paths = await open({ filters: MEDIA_FILTERS, multiple: true });
    if (paths && paths.length > 0) await media.import(paths);
  }

  /** Runs an action on the selected item, showing any error. */
  async function onSelected(action: (item: MediaItem) => Promise<unknown>) {
    if (!selected) return;
    try {
      await action(selected);
    } catch (error) {
      engine.showError(error);
    }
  }

  async function remove(item: MediaItem) {
    const answer = await prompts.ask({
      title: t("media.deleteTitle"),
      message: t("media.deleteOne", { name: item.name }),
      buttons: [
        { id: "cancel", label: t("common.cancel") },
        { id: "delete", label: t("common.delete"), variant: "live" },
      ],
      cancel: "cancel",
    });
    if (answer === "delete") await deleteMedia(item.id);
  }

  function thumbnailUrl(item: MediaItem): string {
    return `${urls.thumbnail({ id: item.id, file: item.file })}?v=${media.thumbnailVersion}`;
  }

  /** Plays sound in the music bar: the chosen file, then the rest of the sound shown. */
  function play(item: MediaItem) {
    const sounds = shown.filter((other) => other.kind === "audio");
    const start = Math.max(0, sounds.indexOf(item));
    const tracks = [...sounds.slice(start), ...sounds.slice(0, start)];
    engine.dispatch({ type: "setPlaylist", tracks, play: true });
  }

  /** Double-click: preview a picture or video, play a sound. */
  function activate(item: MediaItem) {
    if (item.kind === "audio") play(item);
    else showMediaInPreview(item.id).catch((error) => engine.showError(error));
  }

  function kindLabel(item: MediaItem): string {
    return { image: t("media.image"), video: t("media.video"), audio: t("media.sound") }[item.kind];
  }

  /** Click: pick one. ⌘/Ctrl-click: add or remove one. Shift-click: a range. */
  function pick(event: MouseEvent, item: MediaItem) {
    if (event.metaKey || event.ctrlKey) {
      if (picked.has(item.id)) picked.delete(item.id);
      else picked.add(item.id);
    } else if (event.shiftKey && selectedId) {
      const from = shown.findIndex((other) => other.id === selectedId);
      const to = shown.findIndex((other) => other.id === item.id);
      const [start, end] = from < to ? [from, to] : [to, from];
      for (const other of shown.slice(start, end + 1)) picked.add(other.id);
    } else {
      picked.clear();
      picked.add(item.id);
    }
    selectedId = item.id;
  }

  /** The picked items as one schedule item: music for sound, else a slideshow. */
  async function addPicked() {
    const ids = pickedItems.map((item) => item.id);
    try {
      if (pickedItems.every((item) => item.kind === "audio")) {
        await addPlaylistToSchedule(t("schedule.musicTracks", { count: ids.length }), ids);
      } else {
        await addSlideshowToSchedule(ids);
      }
    } catch (error) {
      engine.showError(error);
    }
  }

  async function removePicked() {
    const answer = await prompts.ask({
      title: t("media.deleteTitle"),
      message: t("media.deleteMany", { count: pickedItems.length }),
      buttons: [
        { id: "cancel", label: t("common.cancel") },
        { id: "delete", label: t("common.delete"), variant: "live" },
      ],
      cancel: "cancel",
    });
    if (answer !== "delete") return;
    for (const item of pickedItems) await deleteMedia(item.id);
    picked.clear();
  }

  /** Runs `action`, showing any error. */
  async function attempt(action: () => Promise<unknown>) {
    try {
      await action();
    } catch (error) {
      engine.showError(error);
    }
  }

  /** The Delete key: what is highlighted, as the toolbar's Delete does. */
  function removeHighlighted() {
    // Media is deleted on the main computer.
    if (link.joined) return;
    void (pickedItems.length > 1 ? attempt(removePicked) : onSelected(remove));
  }

  /** The Aspect Ratio choices, as in the toolbar's list. */
  const SCALINGS: [MediaScaling, Parameters<typeof t>[0]][] = [
    ["automatic", "media.fitAutomatic"],
    ["stretch", "media.fitStretch"],
    ["maintain", "media.fitMaintain"],
    ["zoom", "media.fitZoom"],
  ];

  /**
   * The right-click menu: the same actions as the toolbar. On one of
   * several picked items it acts on all of them; otherwise that item is
   * picked first, as a click would.
   */
  function itemMenu(event: MouseEvent, item: MediaItem) {
    // As the toolbar does: what counts is what is picked among the files shown.
    if (pickedItems.length > 1 && picked.has(item.id)) {
      const music = pickedItems.every((one) => one.kind === "audio");
      void showContextMenu(event, [
        {
          label: music ? t("media.addAsMusic") : t("media.addAsSlideshow"),
          action: addPicked,
        },
        !link.joined && "separator",
        !link.joined && { label: t("common.delete"), action: removePicked },
      ]);
      return;
    }
    picked.clear();
    picked.add(item.id);
    selectedId = item.id;

    const picture = item.kind !== "audio";
    const manage = picture && !link.joined;
    void showContextMenu(event, [
      picture
        ? {
            label: t("common.showInPreview"),
            action: () => attempt(() => showMediaInPreview(item.id)),
          }
        : { label: t("common.play"), action: () => play(item) },
      {
        label: t("common.addToSchedule"),
        action: () => attempt(() => addMediaToSchedule(item.id)),
      },
      "separator",
      picture &&
        (item.id === logoId
          ? { label: t("media.removeLogo"), action: () => attempt(() => setLogo(null)) }
          : { label: t("media.setLogo"), action: () => attempt(() => setLogo(item.id)) }),
      manage && {
        label: t("media.aspectRatio"),
        submenu: SCALINGS.map(([scaling, label]) => ({
          label: t(label),
          checked: item.scaling === scaling,
          action: () => attempt(() => setMediaScaling(item.id, scaling)),
        })),
      },
      manage && { label: t("media.newThumbnail"), action: () => attempt(() => media.remake(item)) },
      !link.joined && "separator",
      !link.joined && { label: t("common.delete"), action: () => attempt(() => remove(item)) },
    ]);
  }

  function startDrag(event: DragEvent, item: MediaItem) {
    // Dragging one of the picked items drags them all.
    const dragged = picked.has(item.id) ? pickedItems : [item];
    event.dataTransfer?.setData(MEDIA_DRAG_TYPE, dragged.map((one) => one.id).join("\n"));
    if (event.dataTransfer) event.dataTransfer.effectAllowed = "copy";
  }
</script>

<div class="media-tab">
  <div class="toolbar">
    <div class="filters" role="radiogroup" aria-label={t("media.show")}>
      {#each [
        ["all", t("media.filterAll")],
        ["image", t("media.filterImages")],
        ["video", t("media.filterVideos")],
        ["audio", t("media.filterSound")],
        ...(link.joined ? [] : [["camera", t("media.filterCameras")]]),
      ] as [value, label] (value)}
        <label>
          <input type="radio" bind:group={filter} {value}>
          {label}
        </label>
      {/each}
    </div>

    {#if !link.joined}
      <Button onclick={chooseAndImport} disabled={media.progress !== null}
        >{t("common.import")}</Button
      >
    {/if}
    {#if media.progress}
      <span class="progress">
        {t("media.copying", { name: media.progress.name })}
        {Math.round((media.progress.copied / media.progress.total) * 100)}%
      </span>
    {/if}

    <input
      type="search"
      class="search-bar"
      bind:value={searchQuery}
      placeholder={t("media.searchPlaceholder")}
      aria-label={t("common.search")}
    >

    <span class="spacer"></span>

    {#if pickedItems.length > 1}
      <span class="progress">{t("media.selected", { count: pickedItems.length })}</span>
      {#if !link.joined}
        <Button onclick={removePicked}>{t("common.delete")}</Button>
      {/if}
      <Button variant="primary" onclick={addPicked}>
        {pickedItems.every((item) => item.kind === "audio")
          ? t("media.addAsMusic")
          : t("media.addAsSlideshow")}
      </Button>
    {:else}
      {#if selected && !link.joined}
        <input
          class="name"
          value={selected.name}
          aria-label={t("common.name")}
          onchange={(e) => onSelected((item) => renameMedia(item.id, e.currentTarget.value))}
        >
      {/if}
      {#if selected && selected.kind !== "audio" && !link.joined}
        <!-- Kept in the library, so the screens follow it straight away. -->
        <label class="fit-option" title={t("media.fitHint")}>
          {t("media.aspectRatio")}
          <select
            value={selected.scaling}
            onchange={(e) => {
              const scaling = e.currentTarget.value as MediaScaling;
              void onSelected((item) => setMediaScaling(item.id, scaling));
            }}
          >
            <option value="automatic">{t("media.fitAutomatic")}</option>
            <option value="stretch">{t("media.fitStretch")}</option>
            <option value="maintain">{t("media.fitMaintain")}</option>
            <option value="zoom">{t("media.fitZoom")}</option>
          </select>
        </label>
      {/if}
      {#if selected && selected.kind !== "audio"}
        {#if selected.id === logoId}
          <Button onclick={() => onSelected(() => setLogo(null))}>{t("media.removeLogo")}</Button>
        {:else}
          <Button onclick={() => onSelected((item) => setLogo(item.id))}
            >{t("media.setLogo")}</Button
          >
        {/if}
      {/if}
      {#if selected && selected.kind !== "audio" && !link.joined}
        <Button
          title={t("media.newThumbnailHint")}
          onclick={() => onSelected((item) => media.remake(item))}
        >
          {t("media.newThumbnail")}
        </Button>
      {/if}
      {#if !link.joined}
        <Button disabled={!selected} onclick={() => onSelected(remove)}
          >{t("common.delete")}</Button
        >
      {/if}
      <Button
        disabled={!selected}
        onclick={() => onSelected((item) => addMediaToSchedule(item.id))}
      >
        {t("common.addToSchedule")}
      </Button>
      {#if selected?.kind === "audio"}
        <Button variant="primary" onclick={() => selected && play(selected)}
          >{t("common.play")}</Button
        >
      {:else}
        <Button
          variant="primary"
          disabled={!selected}
          onclick={() => onSelected((item) => showMediaInPreview(item.id))}
        >
          {t("common.showInPreview")}
        </Button>
      {/if}
    {/if}
  </div>

  {#if filter === "camera"}
    <CamerasStrip />
  {/if}

  {#if filter !== "camera"}
    <ul
      class="grid"
      aria-label={t("media.list")}
      tabindex="-1"
      {@attach deleteKey(removeHighlighted)}
    >
      {#each shown as item (item.id)}
        <li>
          <button
            type="button"
            class="card"
            class:selected={picked.has(item.id)}
            draggable="true"
            ondragstart={(event) => startDrag(event, item)}
            onclick={(event) => pick(event, item)}
            ondblclick={() => activate(item)}
            oncontextmenu={(event) => itemMenu(event, item)}
          >
            <span class="picture">
              {#if item.kind === "audio"}
                <span class="note" aria-hidden="true">♪</span>
              {:else}
                <img src={thumbnailUrl(item)} alt="" onerror={() => media.prepare(item)}>
              {/if}
              {#if item.kind !== "image" && item.durationMs}
                <span class="badge">{formatDuration(item.durationMs)}</span>
              {/if}
              {#if item.id === logoId}
                <span class="badge logo">{t("media.logo")}</span>
              {/if}
            </span>
            <span class="caption">
              <span class="title">{item.name}</span>
              <span class="meta">
                {kindLabel(item)}
                {#if item.width && item.height}
                  · {item.width}×{item.height}
                {/if}
                · {formatBytes(item.sizeBytes)}
              </span>
            </span>
          </button>
        </li>
      {:else}
        <li class="empty">
          {t("media.empty")}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .media-tab {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--sw-space-2);
    padding: var(--sw-space-2) var(--sw-space-3);
  }

  .filters {
    display: flex;
    gap: var(--sw-space-3);
    margin-right: var(--sw-space-3);
    color: var(--sw-text-muted);
  }

  .filters label {
    display: flex;
    align-items: center;
    gap: var(--sw-space-1);
  }

  .progress {
    color: var(--sw-text-muted);
  }

  .spacer {
    flex: 1;
  }

  .search-bar {
    width: 180px;
    padding: var(--sw-space-1) var(--sw-space-2);
    border: 1px solid var(--sw-border);
    border-radius: var(--sw-radius-small);
    background: var(--sw-surface-raised);
    color: var(--sw-text);
  }

  .fit-option {
    display: inline-flex;
    align-items: center;
    gap: var(--sw-space-1);
    font-size: var(--sw-font-size-small);
    color: var(--sw-text-muted);
  }

  .fit-option select {
    padding: var(--sw-space-1);
    background: var(--sw-surface-raised);
    border: 1px solid var(--sw-border);
    border-radius: var(--sw-radius-small);
    color: var(--sw-text);
  }

  .name {
    width: 220px;
  }

  .grid {
    list-style: none;
    /* Focused by a click only, for the Delete key; the card shows it. */
    outline: none;
    margin: 0;
    padding: var(--sw-space-3);
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    align-content: start;
    gap: var(--sw-space-3);
    overflow-y: auto;
    flex: 1;
    border-top: 1px solid var(--sw-border);
  }

  .card {
    width: 100%;
    padding: 0;
    border: 2px solid transparent;
    border-radius: var(--sw-radius);
    background: var(--sw-surface-raised);
    cursor: pointer;
    text-align: left;
    overflow: hidden;
  }

  .card:hover {
    border-color: var(--sw-surface-hover);
  }

  .card.selected {
    border-color: var(--sw-accent);
  }

  .picture {
    position: relative;
    display: block;
    aspect-ratio: 16 / 9;
    background: #000;
  }

  .picture img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .note {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    font-size: 48px;
    color: var(--sw-text-faint);
    background: var(--sw-surface);
  }

  .badge {
    position: absolute;
    right: 6px;
    bottom: 6px;
    padding: 1px 6px;
    border-radius: var(--sw-radius-small);
    background: rgba(0, 0, 0, 0.75);
    color: #fff; /* on the picture, in both appearances */
    font-size: var(--sw-font-size-small);
    font-variant-numeric: tabular-nums;
  }

  .badge.logo {
    left: 6px;
    right: auto;
    background: var(--sw-accent);
  }

  .caption {
    display: flex;
    flex-direction: column;
    padding: var(--sw-space-1) var(--sw-space-2) var(--sw-space-2);
  }

  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .meta {
    color: var(--sw-text-faint);
    font-size: var(--sw-font-size-small);
  }

  .empty {
    grid-column: 1 / -1;
    color: var(--sw-text-faint);
    padding: var(--sw-space-4);
    line-height: 1.5;
  }
</style>
