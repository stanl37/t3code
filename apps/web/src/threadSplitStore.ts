import { useAtomValue } from "@effect/atom-react";
import {
  findPane,
  movePaneThread,
  openSplit,
  putPane,
  type SavedPane,
  SavedPanes,
} from "@t3tools/client-runtime/state/saved-panes";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { filterSearchableThreads } from "@t3tools/client-runtime/state/thread-search";
import {
  addSplit,
  canSplitWith,
  MAX_SPLIT_CHATS,
  preferStackedAtom,
  removeSplit,
  splitCapacity,
  splitLayout,
  splitThreadsAtom,
  type SplitWidths,
  type ThreadSplit,
  splitWidthsAtom,
} from "@t3tools/client-runtime/state/thread-split";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import * as Atom from "effect/reactivity/Atom";

import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  writeLocalStorageValue,
} from "./hooks/useLocalStorage";
import { randomUUID } from "./lib/utils";
import { appAtomRegistry } from "./rpc/atomRegistry";
import {
  readEnvironmentThreadGroupsEnabled,
  readThreadShell,
  readThreadShells,
} from "./state/entities";
import { readEnvironment } from "./state/environments";
import { threadEnvironment } from "./state/threads";
import { isThreadPoppedOut } from "./threadPopoutStore";

const SAVED_PANES_KEY = "t3code:saved-panes:v1";
const NO_PANES: SavedPanes = [];
const readPanes = () => readLocalStorageValue(SAVED_PANES_KEY, NO_PANES, SavedPanes);
// Every app window writes the same key, so panes stay in step between windows.
const savedPanesAtom = Atom.make((get) => {
  get.addFinalizer(subscribeLocalStorageKey(SAVED_PANES_KEY, () => get.setSelf(readPanes())));
  return readPanes();
}).pipe(Atom.keepAlive);

function updatePanes(update: (panes: SavedPanes) => SavedPanes) {
  writeLocalStorageValue(SAVED_PANES_KEY, update, NO_PANES, SavedPanes);
}

export const splitCapacityAtom = Atom.make(splitCapacity(0, 0)).pipe(Atom.keepAlive);
const threadSplitAtom = Atom.make((get) => ({
  capacity: get(splitCapacityAtom),
  preferStacked: get(preferStackedAtom),
  threads: get(splitThreadsAtom),
  widths: get(splitWidthsAtom),
}));

export function useSavedPanes() {
  return useAtomValue(savedPanesAtom);
}

export function useThreadSplit(main: ScopedThreadRef | null) {
  const split = useAtomValue(threadSplitAtom);
  const panes = useSavedPanes();
  return main ? openSplit(split, panes, main) : split;
}

/** The chat last focused in the split of `main`. Opening another main chat starts over from it. */
const focusedSplitAtom = Atom.make<{ readonly main: string; readonly chat: string } | null>(
  null,
).pipe(Atom.keepAlive);

/** The visible split chat with the focus, or null while that is `main`. */
export function useFocusedSplitChat(main: ScopedThreadRef | null) {
  const split = useThreadSplit(main);
  const focused = useAtomValue(focusedSplitAtom);
  if (!main || focused?.main !== scopedThreadKey(main)) return null;
  const { visible } = splitLayout(split, main);
  return visible.some((ref) => scopedThreadKey(ref) === focused.chat) ? focused.chat : null;
}

export function focusSplitChat(main: ScopedThreadRef, target: Element) {
  const chat = target.closest<HTMLElement>("[data-split-chat]")?.dataset.splitChat;
  const key = scopedThreadKey(main);
  const current = appAtomRegistry.get(focusedSplitAtom);
  // Popups a chat opened sit outside it, and keep the focus where it was.
  if (!chat || (current?.main === key && current.chat === chat)) return;
  appAtomRegistry.set(focusedSplitAtom, { main: key, chat });
}

function readSplit(main: ScopedThreadRef) {
  return openSplit(appAtomRegistry.get(threadSplitAtom), appAtomRegistry.get(savedPanesAtom), main);
}

const findPaneById = (id: string) =>
  appAtomRegistry.get(savedPanesAtom).find((item) => item.id === id);
const readPane = (ref: ScopedThreadRef) => findPane(appAtomRegistry.get(savedPanesAtom), ref);

function setGroup(threads: readonly ScopedThreadRef[], group: ThreadGroup | null) {
  for (const shell of threads.flatMap((ref) => readThreadShell(ref) ?? [])) {
    if (shell.group?.id === group?.id || !readEnvironmentThreadGroupsEnabled(shell.environmentId))
      continue;
    void runAtomCommand(appAtomRegistry, threadEnvironment.setGroup, {
      environmentId: shell.environmentId,
      input: { threadId: shell.id, group, expectedGroup: shell.group ?? null },
    });
  }
}

/** A pane sits in one group, so its chats join the first of `threads` that has a group. */
function groupPane(threads: readonly ScopedThreadRef[]) {
  const group = threads.map((ref) => readThreadShell(ref)?.group).find(Boolean);
  if (group) setGroup(threads, group);
}

/** Saves `threads`, in screen order, as a pane in the group of `main`. */
export function savePane(
  main: ScopedThreadRef,
  threads: readonly ScopedThreadRef[],
  name: string,
  stacked = false,
) {
  const id = randomUUID();
  const widths = appAtomRegistry.get(splitWidthsAtom);
  updatePanes((panes) => putPane(panes, { id, name, threads, stacked, collapsed: false, widths }));
  appAtomRegistry.set(splitThreadsAtom, []);
  groupPane([main, ...threads]);
  return id;
}

/** The pane whose sidebar heading opens as a name field, right after the sidebar made it. */
export const unnamedPaneAtom = Atom.make<string | null>(null).pipe(Atom.keepAlive);

export function newSidebarPane(threads: readonly ScopedThreadRef[], name: string) {
  const [main] = threads;
  if (main) appAtomRegistry.set(unnamedPaneAtom, savePane(main, threads, name));
}

export function newGroupPane(group: ThreadGroup, name: string) {
  const id = randomUUID();
  updatePanes((panes) =>
    putPane(panes, { id, name, threads: [], stacked: false, collapsed: false, group }),
  );
  appAtomRegistry.set(unnamedPaneAtom, id);
}

/** The group of a pane without chats, under the name the group has now. */
export function readEmptyPaneGroup(id: string) {
  const group = findPaneById(id)?.group;
  return group
    ? (readThreadShells().find((shell) => shell.group?.id === group.id)?.group ?? group)
    : null;
}

/** What the sidebar menu offers for `ref`: its pane, and the panes it can go to. */
export function readPaneChoices(ref: ScopedThreadRef) {
  const own = readPane(ref);
  return {
    inPane: own !== undefined,
    panes: appAtomRegistry
      .get(savedPanesAtom)
      .filter((pane) => pane !== own)
      .map(({ id, name, threads }) => ({ id, name, full: threads.length >= MAX_SPLIT_CHATS })),
  };
}

export function canAddToPane(id: string, ref: ScopedThreadRef) {
  const pane = findPaneById(id);
  return pane !== undefined && pane.threads.length < MAX_SPLIT_CHATS && splitCandidate(ref);
}

export function addToPane(id: string, ref: ScopedThreadRef) {
  if (findPaneById(id)?.threads.length === 0) dropInPane(id, ref, readEmptyPaneGroup(id));
  else {
    dropInPane(id, ref);
    groupPane(findPaneById(id)?.threads ?? []);
  }
}

/** Adds `ref` to a pane whose group the caller knows. Without `group`, the chat keeps its own. */
export function dropInPane(id: string, ref: ScopedThreadRef, group?: ThreadGroup | null) {
  const pane = findPaneById(id);
  if (!pane || pane.threads.length >= MAX_SPLIT_CHATS) return;
  updatePanes((panes) => putPane(panes, { ...pane, threads: [...pane.threads, ref] }));
  if (group !== undefined) setGroup([ref], group);
}

export function reorderPane(key: string, overKey: string) {
  updatePanes((panes) => movePaneThread(panes, key, overKey));
}

export function updatePane(
  id: string,
  change: Partial<Pick<SavedPane, "name" | "stacked" | "collapsed" | "widths">>,
) {
  updatePanes((panes) => panes.map((pane) => (pane.id === id ? { ...pane, ...change } : pane)));
}

/** Forgets the pane. Its chats stay. */
export function removePane(id: string) {
  updatePanes((panes) => panes.filter((pane) => pane.id !== id));
}

export function setStacked(main: ScopedThreadRef, stacked: boolean) {
  const pane = readPane(main);
  if (pane) updatePane(pane.id, { stacked });
  else appAtomRegistry.set(preferStackedAtom, stacked);
}

/** Whether chats sit side by side at widths someone dragged. */
export function hasSplitWidths(split: ThreadSplit, main: ScopedThreadRef) {
  const { visible, stacked } = splitLayout(split, main);
  return split.widths !== undefined && visible.length > 0 && !stacked;
}

export const canEvenSplit = (main: ScopedThreadRef) => hasSplitWidths(readSplit(main), main);

/** Without `widths`, the chats are equally wide. */
export function setSplitWidths(main: ScopedThreadRef, widths: SplitWidths | undefined) {
  const pane = readPane(main);
  if (pane) updatePane(pane.id, { widths });
  else appAtomRegistry.set(splitWidthsAtom, widths);
}

export function splitCandidate(other: ScopedThreadRef, fallback = false) {
  const shell = readThreadShell(other);
  return shell === null
    ? fallback
    : shell.deletedAt == null && filterSearchableThreads([shell]).length > 0;
}

export function canOpenSplit(main: ScopedThreadRef, other: ScopedThreadRef, fromSearch = false) {
  return (
    canSplitWith(readSplit(main), main, other) &&
    splitCandidate(other, fromSearch) &&
    readEnvironment(other.environmentId)?.connection.phase === "connected" &&
    !isThreadPoppedOut(main) &&
    !isThreadPoppedOut(other)
  );
}

export function splitDropLayout(main: ScopedThreadRef, target: HTMLElement, y: number) {
  const { stacked, canSwitch, peers } = splitLayout(readSplit(main), main);
  if (!canSwitch || peers.length) return { stacked, canSwitch: false };
  const { top, height } = target.getBoundingClientRect();
  return { stacked: y > top + (height * 2) / 3, canSwitch: true };
}

export function splitWith(main: ScopedThreadRef, other: ScopedThreadRef) {
  const threads = addSplit(readSplit(main), main, other);
  const pane = readPane(main);
  if (!pane) {
    appAtomRegistry.set(splitThreadsAtom, threads);
    return;
  }
  updatePanes((panes) => putPane(panes, { ...pane, threads }));
  groupPane([main, ...threads]);
}

/** Closes `ref` in the split `main` shows. */
export function closeSplit(main: ScopedThreadRef, ref: ScopedThreadRef) {
  const pane = readPane(main);
  if (!pane) {
    appAtomRegistry.update(splitThreadsAtom, (threads) => removeSplit(threads, ref));
    return;
  }
  const key = scopedThreadKey(ref);
  updatePanes((panes) =>
    putPane(panes, {
      ...pane,
      threads: pane.threads.filter((item) => scopedThreadKey(item) !== key),
    }),
  );
}

export function exitSplit() {
  appAtomRegistry.set(splitThreadsAtom, []);
}
