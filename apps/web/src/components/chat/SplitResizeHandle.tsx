import { MIN_CHAT_WIDTH } from "@t3tools/client-runtime/state/thread-split";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

import { useResizeDrag } from "../../hooks/useResizeDrag";
import { setSplitWidths } from "../../threadSplitStore";
import { RightPanelResizeHandle } from "../preview/RightPanelResizeHandle";

function startResize(handle: HTMLElement, main: ScopedThreadRef) {
  const own = handle.closest<HTMLElement>("[data-split-chat]");
  const chats = [
    ...(own?.parentElement?.querySelectorAll<HTMLElement>(":scope > [data-split-chat]") ?? []),
  ]
    .map((element) => {
      const { left, width } = element.getBoundingClientRect();
      return { element, left, width, grow: element.style.flexGrow };
    })
    .sort((a, b) => a.left - b.left);
  const index = chats.findIndex((chat) => chat.element === own);
  const left = chats[index - 1];
  const right = chats[index];
  if (!left || !right) return null;
  // An average chat weighs 1, so one that joins later gets an average width.
  const average = chats.reduce((sum, chat) => sum + chat.width, 0) / chats.length;
  const pair = left.width + right.width;
  const restore = () => {
    for (const chat of chats) chat.element.style.flexGrow = chat.grow;
  };
  return {
    width: left.width,
    edge: "right" as const,
    bounds: { min: MIN_CHAT_WIDTH, max: pair - MIN_CHAT_WIDTH },
    resize: (width: number) => {
      left.width = width;
      right.width = pair - width;
      for (const chat of chats) chat.element.style.flexGrow = String(chat.width / average);
      return width;
    },
    finish: (_width: number, moved: boolean) => {
      if (!moved) return restore();
      const widths = chats.map((chat) => [chat.element.dataset.splitChat, chat.width / average]);
      setSplitWidths(main, Object.fromEntries(widths));
    },
    cleanup: (committed: boolean) => {
      if (!committed) restore();
    },
  };
}

/** Drags the border between this split chat and the one to its left. A double click evens them all. */
export function SplitResizeHandle({ main }: { main: ScopedThreadRef }) {
  const handlers = useResizeDrag<HTMLElement>((event) => startResize(event.currentTarget, main));
  return (
    <div className="contents" onDoubleClick={() => setSplitWidths(main, undefined)}>
      <RightPanelResizeHandle handlers={handlers} className="w-1.5 [-webkit-app-region:no-drag]" />
    </div>
  );
}
