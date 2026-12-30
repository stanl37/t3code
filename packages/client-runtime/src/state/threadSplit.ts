import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as Atom from "effect/reactivity/Atom";

import { scopedThreadKey, scopeThreadRef } from "../environment/scoped.ts";
import type { EnvironmentThreadShell } from "./models.ts";
import { filterSearchableThreads } from "./threadSearch.ts";

export const MIN_CHAT_WIDTH = 300;
const MIN_CHAT_HEIGHT = 320;
export const MAX_SPLIT_CHATS = 4;

export const splitThreadsAtom = Atom.make<readonly ScopedThreadRef[]>([]).pipe(Atom.keepAlive);

/** Relative chat widths by scoped thread key. A chat without one has the average width, 1. */
export type SplitWidths = Readonly<Record<string, number>>;

export const splitWidthsAtom = Atom.make<SplitWidths | undefined>(undefined).pipe(Atom.keepAlive);

export const preferStackedAtom = Atom.make(false).pipe(Atom.keepAlive);

export interface ThreadSplit {
  readonly capacity: ReturnType<typeof splitCapacity>;
  readonly preferStacked: boolean;
  readonly threads: readonly ScopedThreadRef[];
  readonly widths?: SplitWidths | undefined;
}

export function splitCapacity(width: number, height: number) {
  return {
    columns: Math.max(1, Math.min(MAX_SPLIT_CHATS, Math.floor(width / MIN_CHAT_WIDTH))),
    canStack: width >= MIN_CHAT_WIDTH && height >= 2 * MIN_CHAT_HEIGHT,
  };
}

// The current route is the main chat. Switching to another member keeps every chat in place,
// while opening an unrelated thread leaves the group intact for the return trip.
export function splitLayout(split: ThreadSplit, main: ScopedThreadRef) {
  const key = scopedThreadKey(main);
  const position = split.threads.findIndex((ref) => scopedThreadKey(ref) === key);
  const peers = position === -1 ? [] : split.threads.filter((_, index) => index !== position);
  const { columns, canStack } = split.capacity;
  const canSwitch = canStack && columns > 1 && peers.length <= 1;
  const stacked = canStack && (columns === 1 || (canSwitch && split.preferStacked));
  const count = stacked ? 2 : columns;
  return {
    peers,
    stacked,
    canSwitch,
    visible: peers.slice(0, count - 1),
    /** How many of the visible peers sit before the main chat. */
    before: Math.min(Math.max(position, 0), count - 1),
    canAdd: peers.length + 1 < count,
  };
}

export function splitCandidates(
  threads: readonly EnvironmentThreadShell[],
  connected: readonly EnvironmentId[],
  excluded: readonly ScopedThreadRef[],
) {
  const omit = new Set(excluded.map(scopedThreadKey));
  return filterSearchableThreads(threads).filter(
    (thread) =>
      connected.includes(thread.environmentId) &&
      !omit.has(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))),
  );
}

export function canSplitWith(split: ThreadSplit, main: ScopedThreadRef, other: ScopedThreadRef) {
  const { peers, canAdd } = splitLayout(split, main);
  const key = scopedThreadKey(other);
  return (
    canAdd && scopedThreadKey(main) !== key && !peers.some((ref) => scopedThreadKey(ref) === key)
  );
}

export function addSplit(split: ThreadSplit, main: ScopedThreadRef, other: ScopedThreadRef) {
  return canSplitWith(split, main, other)
    ? [...(splitLayout(split, main).peers.length > 0 ? split.threads : [main]), other]
    : split.threads;
}

export function removeSplit(threads: readonly ScopedThreadRef[], ref: ScopedThreadRef) {
  const key = scopedThreadKey(ref);
  const remaining = threads.filter((item) => scopedThreadKey(item) !== key);
  return remaining.length > 1 ? remaining : [];
}
