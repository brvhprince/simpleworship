// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteKey } from "./delete-key.ts";

describe("deleteKey", () => {
  const remove = vi.fn();
  let list: HTMLElement;
  let card: HTMLElement;
  let stop: (() => void) | undefined;

  beforeEach(() => {
    remove.mockReset();
    document.body.innerHTML = `<input><ul tabindex="-1"><li>Card</li></ul>`;
    list = document.querySelector("ul") as HTMLElement;
    card = document.querySelector("li") as HTMLElement;
    stop = deleteKey(remove)(list) as () => void;
  });

  afterEach(() => stop?.());

  function press(key: string, options: KeyboardEventInit = {}) {
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }),
    );
  }

  it("deletes with either key once something in the list was clicked", () => {
    press("Delete");
    expect(remove).not.toHaveBeenCalled();

    card.click();
    press("Delete");
    press("Backspace");
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it("leaves typing alone", () => {
    card.click();
    document.querySelector("input")?.focus();
    press("Backspace");
    expect(remove).not.toHaveBeenCalled();
  });

  it("ignores a held key and key combinations", () => {
    card.click();
    press("Delete", { repeat: true });
    press("Backspace", { metaKey: true });
    expect(remove).not.toHaveBeenCalled();
  });
});
