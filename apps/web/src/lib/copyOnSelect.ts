import { focusedClipboard } from "../threadPopoutStore";
import { SELECTION_MULTI_CLICK_INTERVAL_MS } from "./selectionActions";

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false" i])';
const DRAG_THRESHOLD_PX = 3;

type Point = Pick<MouseEvent, "clientX" | "clientY">;

/**
 * Follows one mouse gesture and calls `onSelect` when it changed the selection. A drag reports as
 * it ends. Double and triple clicks report once, after the click sequence.
 */
function trackSelectionGesture(view: Window, onSelect: () => void) {
  let origin: Point | null = null;
  let changed = false;
  let timer: number | null = null;
  const cancel = () => {
    if (timer !== null) view.clearTimeout(timer);
    timer = origin = null;
    changed = false;
  };
  return {
    cancel,
    press(point: Point) {
      cancel();
      origin = point;
    },
    // Without a change, a click on a button would copy an older selection again.
    selectionChanged() {
      changed = true;
    },
    release(point: Point) {
      if (origin === null) return;
      const dragged =
        Math.hypot(point.clientX - origin.clientX, point.clientY - origin.clientY) >
        DRAG_THRESHOLD_PX;
      origin = null;
      timer = view.setTimeout(
        () => {
          timer = null;
          if (changed) onSelect();
        },
        // The browser reports a selection change in a later task than the mouse event.
        dragged ? 0 : SELECTION_MULTI_CLICK_INTERVAL_MS,
      );
    },
  };
}

function isPlainPrimaryPress(event: MouseEvent): boolean {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** Calls `onSelect` when a mouse gesture that starts in `container` changes the page's selection. */
export function observeCopyOnSelect(container: HTMLElement, onSelect: () => void): () => void {
  const document = container.ownerDocument;
  const view = document.defaultView!;
  const gesture = trackSelectionGesture(view, onSelect);
  const onMouseDown = (event: MouseEvent) => {
    const target = event.target as Element;
    if (
      isPlainPrimaryPress(event) &&
      container.contains(target) &&
      !target.closest(EDITABLE_SELECTOR)
    ) {
      gesture.press(event);
    } else {
      gesture.cancel();
    }
  };
  // The release may land anywhere, so these listen beyond the container.
  view.addEventListener("mousedown", onMouseDown, true);
  view.addEventListener("mouseup", gesture.release, true);
  document.addEventListener("selectionchange", gesture.selectionChanged);
  return () => {
    gesture.cancel();
    view.removeEventListener("mousedown", onMouseDown, true);
    view.removeEventListener("mouseup", gesture.release, true);
    document.removeEventListener("selectionchange", gesture.selectionChanged);
  };
}

/**
 * The same for a terminal, which draws its own selection: the caller passes on its changes. The
 * terminal captures the pointer, and a press on a link sends no mouse events.
 */
export function observeTerminalCopyOnSelect(mount: HTMLElement, onSelect: () => void) {
  const gesture = trackSelectionGesture(mount.ownerDocument.defaultView!, onSelect);
  const onPointerDown = (event: PointerEvent) => {
    if (event.button === 0 && event.pointerType !== "touch") gesture.press(event);
    else gesture.cancel();
  };
  mount.addEventListener("pointerdown", onPointerDown, true);
  mount.addEventListener("pointerup", gesture.release);
  mount.addEventListener("pointercancel", gesture.cancel);
  return {
    selectionChanged: gesture.selectionChanged,
    dispose() {
      gesture.cancel();
      mount.removeEventListener("pointerdown", onPointerDown, true);
      mount.removeEventListener("pointerup", gesture.release);
      mount.removeEventListener("pointercancel", gesture.cancel);
    },
  };
}

/** The text the page's own copy handlers would put on the clipboard for this selection. */
function readCopyText(document: Document, selection: Selection): string {
  const start = selection.getRangeAt(0).startContainer;
  const target = start.nodeType === 1 ? (start as Element) : start.parentElement;
  const clipboardData = new DataTransfer();
  target?.dispatchEvent(
    new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData }),
  );
  return clipboardData.getData("text/plain") || selection.toString();
}

/**
 * Copies the selection as the copy shortcut does, so chat messages keep their own copy handling.
 * Resolves to the copied text, or null when nothing was copied.
 */
export async function copyDocumentSelection(document: Document): Promise<string | null> {
  const selection = document.getSelection();
  if (!selection || selection.isCollapsed || !selection.toString().trim()) return null;
  let text = selection.toString();
  const onCopy = (event: ClipboardEvent) => {
    if (event.defaultPrevented) text = event.clipboardData?.getData("text/plain") || text;
  };
  const view = document.defaultView!;
  view.addEventListener("copy", onCopy);
  try {
    if (document.execCommand("copy")) return text;
  } finally {
    view.removeEventListener("copy", onCopy);
  }
  // Chromium refuses the command once a drag has lasted longer than the press's user activation.
  return copyText(readCopyText(document, selection));
}

/** Leaves focus and the selection alone. Resolves to the copied text, or null on failure. */
export async function copyText(text: string): Promise<string | null> {
  if (!text.trim()) return null;
  try {
    await focusedClipboard().writeText(text);
    return text;
  } catch {
    return null;
  }
}
