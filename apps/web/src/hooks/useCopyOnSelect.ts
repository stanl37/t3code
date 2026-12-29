import { getMessages, msg } from "gt-react";
import { useEffect } from "react";

import { toastManager } from "~/components/ui/toast";
import { useClientSettings } from "~/hooks/useSettings";
import { copyDocumentSelection, observeCopyOnSelect } from "~/lib/copyOnSelect";

const COPIED_TOAST_TIMEOUT_MS = 2_000;
let copiedToastId: ReturnType<typeof toastManager.add> | null = null;

/** Says how much was copied. Null means nothing was. */
export async function showCopiedOnSelectToast(text: string | null): Promise<void> {
  if (text === null) return;
  const m = await getMessages();
  if (copiedToastId !== null) toastManager.close(copiedToastId);
  const count = Array.from(text).length;
  copiedToastId = toastManager.add({
    type: "success",
    title:
      count === 1
        ? m(msg("Copied 1 char to clipboard"))
        : m(msg`Copied ${{ count }} chars to clipboard`),
    timeout: COPIED_TOAST_TIMEOUT_MS,
  });
}

/** Copies text as soon as the user finishes highlighting it with the mouse in `container`. */
export function useCopyOnSelect(container: HTMLElement | null): void {
  const enabled = useClientSettings((settings) => settings.copyOnSelect);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to window mouse events for the container
  useEffect(() => {
    if (!container || !enabled) return;
    return observeCopyOnSelect(container, () => {
      void copyDocumentSelection(container.ownerDocument).then(showCopiedOnSelectToast);
    });
  }, [container, enabled]);
}
