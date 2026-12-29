import { describe, expect, it, vi } from "vite-plus/test";

import { copyDocumentSelection, observeCopyOnSelect } from "./copyOnSelect";

function setup() {
  const stack = new DisposableStack();
  const container = stack.adopt(document.body.appendChild(document.createElement("div")), (e) =>
    e.remove(),
  );
  container.innerHTML = "<p>alpha bravo</p><button>Run</button><textarea>draft</textarea>";
  const paragraph = container.querySelector("p")!;
  const text = paragraph.firstChild as Text;
  const onSelect = vi.fn<() => void>();
  stack.defer(observeCopyOnSelect(container, onSelect));
  stack.defer(() => document.getSelection()?.removeAllRanges());
  const mouse = (type: "mousedown" | "mouseup", target: Element, clientX: number) =>
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX }));
  return {
    paragraph,
    onSelect,
    button: container.querySelector("button")!,
    textarea: container.querySelector("textarea")!,
    select: (start: number, end: number) =>
      document.getSelection()!.setBaseAndExtent(text, start, text, end),
    /** Presses, changes the selection, and releases `distance` pixels away. */
    gesture(target: Element, distance: number, changeSelection?: () => void) {
      mouse("mousedown", target, 10);
      changeSelection?.();
      mouse("mouseup", document.body, 10 + distance);
    },
    [Symbol.dispose]: () => stack.dispose(),
  };
}

describe("observeCopyOnSelect", () => {
  it("reports each finished highlight, also of text that was highlighted before", async () => {
    using view = setup();
    view.gesture(view.paragraph, 40, () => view.select(0, 5));
    await vi.waitFor(() => expect(view.onSelect).toHaveBeenCalledTimes(1));
    view.gesture(view.paragraph, 40, () => {
      document.getSelection()!.removeAllRanges();
      view.select(0, 5);
    });
    await vi.waitFor(() => expect(view.onSelect).toHaveBeenCalledTimes(2));
  });

  it("reports a multi-click once, and ignores clicks and drags that select nothing new", async () => {
    using view = setup();
    view.gesture(view.paragraph, 40, () => view.select(0, 5));
    await vi.waitFor(() => expect(view.onSelect).toHaveBeenCalledTimes(1));

    view.gesture(view.button, 0);
    view.gesture(view.button, 40);
    view.gesture(view.textarea, 40, () => view.select(0, 7));
    view.gesture(view.paragraph, 0, () => view.select(0, 5));
    view.gesture(view.paragraph, 0, () => view.select(0, 11));
    await vi.waitFor(() => expect(view.onSelect).toHaveBeenCalledTimes(2));
  });
});

describe("copyDocumentSelection", () => {
  it("copies what the page's copy handler provides, also when the browser refuses the command", async () => {
    using view = setup();
    view.paragraph.addEventListener("copy", (event) => {
      event.preventDefault();
      event.clipboardData!.setData("text/plain", "- alpha");
    });
    using writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    using execCommand = vi.spyOn(document, "execCommand").mockReturnValue(false);
    expect(await copyDocumentSelection(document)).toBeNull();

    view.select(0, 5);
    expect(await copyDocumentSelection(document)).toBe("- alpha");
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(writeText).toHaveBeenCalledExactlyOnceWith("- alpha");
  });
});
