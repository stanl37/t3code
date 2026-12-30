import { ScopedThreadRef } from "@t3tools/contracts/environment";
import { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import * as Schema from "effect/Schema";

import { scopedThreadKey, scopeThreadRef } from "../environment/scoped.ts";
import type { EnvironmentThreadShell } from "./models.ts";
import { MAX_SPLIT_CHATS, type ThreadSplit } from "./threadSplit.ts";

/** A named split view. Its chats are in screen order, and a chat is in at most one pane. */
export const SavedPane = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  threads: Schema.Array(ScopedThreadRef),
  stacked: Schema.Boolean,
  collapsed: Schema.Boolean,
  /** Relative widths by scoped thread key. */
  widths: Schema.optional(Schema.Record(Schema.String, Schema.Finite)),
  /** Where a pane without chats sits. Its first chat joins this group. */
  group: Schema.optional(ThreadGroup),
});
export type SavedPane = typeof SavedPane.Type;
export const SavedPanes = Schema.Array(SavedPane);
export type SavedPanes = typeof SavedPanes.Type;

const holds = (pane: SavedPane, key: string) =>
  pane.threads.some((ref) => scopedThreadKey(ref) === key);

export function findPane(panes: SavedPanes, ref: ScopedThreadRef) {
  const key = scopedThreadKey(ref);
  return panes.find((pane) => holds(pane, key));
}

/** The split `main` opens in: its saved pane when it has one, otherwise the unsaved split. */
export function openSplit<T extends ThreadSplit>(
  split: T,
  panes: SavedPanes,
  main: ScopedThreadRef,
): T {
  const pane = findPane(panes, main);
  return pane
    ? { ...split, threads: pane.threads, preferStacked: pane.stacked, widths: pane.widths }
    : split;
}

/**
 * Adds or replaces a pane. Its chats leave any other pane, and a pane that loses its last chat goes
 * away. A new pane without chats stays until it gets one.
 */
export function putPane(panes: SavedPanes, pane: SavedPane): SavedPanes {
  const next = { ...pane, threads: pane.threads.slice(0, MAX_SPLIT_CHATS) };
  const taken = new Set(next.threads.map(scopedThreadKey));
  const others = panes.map((item) =>
    item.id === pane.id
      ? next
      : item.threads.some((ref) => taken.has(scopedThreadKey(ref)))
        ? { ...item, threads: item.threads.filter((ref) => !taken.has(scopedThreadKey(ref))) }
        : item,
  );
  const hadChats = new Set(panes.flatMap((item) => (item.threads.length > 0 ? [item.id] : [])));
  return (panes.some((item) => item.id === pane.id) ? others : [...others, next]).filter(
    (item) => item.threads.length > 0 || !hadChats.has(item.id),
  );
}

/** Moves a pane's chat to the place of another one of its chats. Both are scoped thread keys. */
export function movePaneThread(panes: SavedPanes, key: string, overKey: string): SavedPanes {
  return panes.map((pane) => {
    const threads = [...pane.threads];
    const from = threads.findIndex((ref) => scopedThreadKey(ref) === key);
    const to = threads.findIndex((ref) => scopedThreadKey(ref) === overKey);
    if (from === -1 || to === -1 || from === to) return pane;
    threads.splice(to, 0, ...threads.splice(from, 1));
    return { ...pane, threads };
  });
}

type Listed = Pick<EnvironmentThreadShell, "environmentId" | "id" | "group">;
const listedKey = (thread: Listed) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
const runKey = (pane: SavedPane, thread: Listed) => `${pane.id}:${thread.group?.id ?? ""}`;

/**
 * Lists each pane's chats together, in pane order, where its highest chat sits. Chats of one pane
 * in different groups stay under their own groups.
 */
export function adjacentPaneMembers<T extends Listed>(
  threads: readonly T[],
  panes: SavedPanes,
): readonly T[] {
  const paneByKey = new Map(
    panes.flatMap((pane) => pane.threads.map((ref) => [scopedThreadKey(ref), pane] as const)),
  );
  const runs = new Map<string, T[]>();
  for (const thread of threads) {
    const pane = paneByKey.get(listedKey(thread));
    if (!pane) continue;
    const run = runs.get(runKey(pane, thread));
    if (run) run.push(thread);
    else runs.set(runKey(pane, thread), [thread]);
  }
  if (runs.size === 0) return threads;
  return threads.flatMap((thread) => {
    const pane = paneByKey.get(listedKey(thread));
    if (!pane) return [thread];
    const run = runs.get(runKey(pane, thread));
    if (!run) return [];
    runs.delete(runKey(pane, thread));
    const order = pane.threads.map(scopedThreadKey);
    return run.sort((a, b) => order.indexOf(listedKey(a)) - order.indexOf(listedKey(b)));
  });
}

export interface PaneRow {
  readonly pane: SavedPane;
  readonly first: boolean;
  readonly last: boolean;
  /** The pane's rows are the last ones of their group. */
  readonly endsGroup: boolean;
}

/** Where each listed chat sits in its pane's run of rows. Takes lists from adjacentPaneMembers. */
export function paneRows(sections: ReadonlyArray<readonly Listed[]>, panes: SavedPanes) {
  const rows = new Map<string, PaneRow>();
  if (panes.length === 0) return rows;
  for (const threads of sections) {
    const runs = threads.map((thread) => {
      const pane = findPane(panes, scopeThreadRef(thread.environmentId, thread.id));
      return pane && { pane, run: runKey(pane, thread) };
    });
    let endsGroup = false;
    for (let index = threads.length - 1; index >= 0; index -= 1) {
      const thread = threads[index]!;
      const entry = runs[index];
      const last = entry?.run !== runs[index + 1]?.run;
      if (last) endsGroup = thread.group?.id !== threads[index + 1]?.group?.id;
      if (!entry) continue;
      rows.set(listedKey(thread), {
        pane: entry.pane,
        first: entry.run !== runs[index - 1]?.run,
        last,
        endsGroup,
      });
    }
  }
  return rows;
}
