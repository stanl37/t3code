import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  MIN_CHAT_WIDTH,
  splitCapacity,
  splitLayout,
} from "@t3tools/client-runtime/state/thread-split";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react";
import { Columns2Icon, Rows2Icon } from "lucide-react";
import type { CSSProperties, ReactNode, SyntheticEvent } from "react";

import { observeResize } from "../../lib/observeResize";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { cn } from "../../lib/utils";
import {
  focusSplitChat,
  splitCapacityAtom,
  useFocusedSplitChat,
  useThreadSplit,
} from "../../threadSplitStore";
import { EmbeddedThread } from "./EmbeddedThread";
import { SplitResizeHandle } from "./SplitResizeHandle";
import { SplitThreadHeader } from "./SplitThreadHeader";
import { useSplitChat } from "./useSplitChat";

const UNFOCUSED_TITLE = "[&_[data-chat-header]_[aria-current=page]]:text-muted-foreground";

// Only the main chat row measures the space left by the sidebar and right panel.
function observeSplitSize(row: HTMLDivElement) {
  const stop = observeResize(row, ([entry]) => {
    if (!entry) return;
    const { width, height } = entry.contentRect;
    const capacity = splitCapacity(width, height);
    const current = appAtomRegistry.get(splitCapacityAtom);
    if (current.columns !== capacity.columns || current.canStack !== capacity.canStack) {
      appAtomRegistry.set(splitCapacityAtom, capacity);
    }
  });
  return () => {
    stop();
    appAtomRegistry.set(splitCapacityAtom, splitCapacity(0, 0));
  };
}

export function SplitThreadPanes({
  main,
  header,
  rightPanelOpen,
  children,
}: {
  main: ScopedThreadRef | null;
  /** The main chat's title bar. Every split chat has its own, so each reaches the window's top. */
  header: ReactNode;
  rightPanelOpen: boolean;
  children: ReactNode;
}) {
  const gt = useGT();
  const split = useThreadSplit(main);
  const layout = main ? splitLayout(split, main) : null;
  const count = layout?.visible.length ?? 0;
  // The chat at the top left clears the sidebar button, and the one at the top right the panel ones.
  const place = (position: number) => ({
    start: position === 0,
    end: position === (layout?.stacked ? 0 : count),
  });
  const mainPlace = place(layout?.before ?? 0);
  const mainKey = main ? scopedThreadKey(main) : undefined;
  const focused = useFocusedSplitChat(main) ?? mainKey;
  const onFocus = (event: SyntheticEvent) => {
    if (main && event.target instanceof Element) focusSplitChat(main, event.target);
  };
  const resizable = count > 0 && layout?.stacked === false;
  const width = (key: string | undefined) =>
    resizable ? { flexGrow: split.widths?.[key ?? ""] ?? 1, minWidth: MIN_CHAT_WIDTH } : undefined;
  return (
    <div
      ref={main ? observeSplitSize : undefined}
      data-thread-split-main={mainKey}
      onFocusCapture={onFocus}
      onPointerDownCapture={onFocus}
      className={`group/split relative flex min-h-0 min-w-0 flex-1 ${layout?.stacked ? "flex-col" : ""}`}
    >
      <div
        data-split={count ? "" : undefined}
        data-split-chat={mainKey}
        data-split-start={mainPlace.start}
        data-split-end={mainPlace.end}
        className={cn(
          "group/split-chat flex min-h-0 min-w-0 flex-1 flex-col data-split:relative",
          focused !== mainKey && UNFOCUSED_TITLE,
        )}
        style={width(mainKey)}
      >
        {header}
        {children}
        {main && resizable && !mainPlace.start ? <SplitResizeHandle main={main} /> : null}
      </div>
      {main &&
        layout?.visible.map((ref, index) => (
          <SplitThread
            key={scopedThreadKey(ref)}
            main={main}
            threadRef={ref}
            stacked={layout.stacked}
            before={index < layout.before}
            width={width(scopedThreadKey(ref))}
            focused={focused === scopedThreadKey(ref)}
            {...place(index < layout.before ? index : index + 1)}
            rightPanelOpen={rightPanelOpen}
          />
        ))}
      {layout?.canAdd ? (
        <div
          role="status"
          className="pointer-events-none absolute right-2 bottom-2 z-40 hidden items-center justify-center rounded-2xl border-2 border-dashed border-primary/60 bg-primary/10 group-data-[thread-context-over=split]/split:top-2 group-data-[thread-context-over=split]/split:w-(--split-preview-width) group-data-[thread-context-over=split]/split:flex group-data-[thread-context-over=below]/split:inset-x-2 group-data-[thread-context-over=below]/split:top-1/2 group-data-[thread-context-over=below]/split:flex"
          style={
            {
              "--split-preview-width": `calc(${100 / (layout.visible.length + 2)}% - 1rem)`,
            } as CSSProperties
          }
        >
          <span className="flex items-center gap-2 rounded-full border border-primary/25 bg-background/95 px-4 py-2.5 text-sm font-medium shadow-lg">
            <Columns2Icon
              aria-hidden
              className="size-4 text-primary group-data-[thread-context-over=below]/split:hidden"
            />
            <Rows2Icon
              aria-hidden
              className="hidden size-4 text-primary group-data-[thread-context-over=below]/split:block"
            />
            {gt`Open in split view`}
          </span>
        </div>
      ) : null}
    </div>
  );
}

function SplitThread({
  main,
  threadRef,
  stacked,
  before,
  width,
  focused,
  ...place
}: {
  main: ScopedThreadRef;
  threadRef: ScopedThreadRef;
  stacked: boolean;
  /** This chat sits before the main one, which comes first in the DOM. */
  before: boolean;
  /** Set when the chats sit side by side. */
  width: CSSProperties | undefined;
  focused: boolean;
  start: boolean;
  end: boolean;
  rightPanelOpen: boolean;
}) {
  const chat = useSplitChat(threadRef);
  return (
    <section
      data-side-chat-pane
      aria-label={chat.title}
      data-split=""
      data-split-chat={scopedThreadKey(threadRef)}
      data-split-end={place.end && !place.rightPanelOpen}
      className={`group/split-chat relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-border ${before ? `-order-1 ${stacked ? "border-b" : "border-r"}` : stacked ? "border-t" : "border-l"} ${focused ? "" : UNFOCUSED_TITLE}`}
      style={width}
    >
      <SplitThreadHeader main={main} threadRef={threadRef} chat={chat} {...place} />
      {chat.unavailable ? null : <EmbeddedThread threadRef={threadRef} showDetails />}
      {width && !place.start ? <SplitResizeHandle main={main} /> : null}
    </section>
  );
}
