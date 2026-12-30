// The engine store: sending a preview slide live.
import type { Command, Transport } from "@simpleworship/protocol";
import { describe, expect, it, vi } from "vitest";

vi.mock("./tauri-transport.ts", () => ({ tauriTransport: {} }));

import { EngineStore } from "./engine.svelte.ts";

/** A store whose commands wait until the test answers them. */
function storeWithHeldCommands() {
  const sent: { command: Command; accept: () => void; refuse: (error: Error) => void }[] = [];
  const transport = {
    dispatch: (command: Command) =>
      new Promise<void>((accept, refuse) => sent.push({ command, accept, refuse })),
  } as Partial<Transport> as Transport;
  return { store: new EngineStore(transport), sent };
}

describe("sendPreviewSlideLive", () => {
  it("goes live only once the slide has been selected", async () => {
    const { store, sent } = storeWithHeldCommands();
    const done = store.sendPreviewSlideLive(3);
    await Promise.resolve();
    expect(sent.map((one) => one.command)).toEqual([{ type: "selectPreviewSlide", index: 3 }]);

    sent[0]?.accept();
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1]?.command).toEqual({ type: "goLive" });
    sent[1]?.accept();
    await done;
    expect(store.error).toBeNull();
  });

  it("does not go live if the slide could not be selected", async () => {
    const { store, sent } = storeWithHeldCommands();
    const done = store.sendPreviewSlideLive(9);
    sent[0]?.refuse(new Error("no such slide"));
    await done;
    expect(sent).toHaveLength(1);
    expect(store.error).toBe("no such slide");
  });
});
