/**
 * The Delete key in a library list: the same as the toolbar's Delete button.
 *
 * ```svelte
 * <ul tabindex="-1" {@attach deleteKey(() => remove(selected))}>
 * ```
 */

import type { Attachment } from "svelte/attachments";

/**
 * Whether a key press asks to delete what is selected. Backspace counts: it
 * is the key marked "delete" on a Mac.
 */
export function isDeleteKey(event: KeyboardEvent): boolean {
  const isModified = event.metaKey || event.ctrlKey || event.altKey || event.shiftKey;
  return (event.key === "Delete" || event.key === "Backspace") && !isModified && !event.repeat;
}

/**
 * Runs `remove` when Delete is pressed while the list has the focus, which a
 * click on anything in it gives it.
 *
 * The click has to: on a Mac, clicking a button does not focus it, so the
 * key press would otherwise go to the page and never reach the list. The
 * list needs a `tabindex` for this.
 */
export function deleteKey(remove: () => unknown): Attachment<HTMLElement> {
  return (list) => {
    const takeFocus = () => {
      if (!list.contains(document.activeElement)) list.focus({ preventScroll: true });
    };
    const handleKeydown = (event: KeyboardEvent) => {
      if (!isDeleteKey(event)) return;
      event.preventDefault();
      void remove();
    };

    list.addEventListener("click", takeFocus);
    list.addEventListener("keydown", handleKeydown);
    return () => {
      list.removeEventListener("click", takeFocus);
      list.removeEventListener("keydown", handleKeydown);
    };
  };
}
