import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import * as Schema from "effect/Schema";
import * as Atom from "effect/reactivity/Atom";

import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  writeLocalStorageValue,
} from "./hooks/useLocalStorage";

const MUTED_KEY = "t3code:muted-threads:v1";
/** Scoped thread keys, and `group:<id>` for a group with all its threads, later ones included. */
const Muted = Schema.Array(Schema.String);
const NONE: typeof Muted.Type = [];
const readMuted = () => readLocalStorageValue(MUTED_KEY, NONE, Muted);
// Every app window writes the same key, so a mute applies to all of them at once.
const mutedAtom = Atom.make((get) => {
  get.addFinalizer(subscribeLocalStorageKey(MUTED_KEY, () => get.setSelf(readMuted())));
  return readMuted();
}).pipe(Atom.keepAlive);

type Group = Pick<ThreadGroup, "id"> | null | undefined;
const groupKey = (group: NonNullable<Group>) => `group:${group.id}`;

const toggle = (key: string) =>
  writeLocalStorageValue(
    MUTED_KEY,
    (muted: typeof Muted.Type) =>
      muted.includes(key) ? muted.filter((item) => item !== key) : [...muted, key],
    NONE,
    Muted,
  );

/** What silences a thread's finished turns on this device: its group, the thread itself, or nothing. */
export function readMute(ref: ScopedThreadRef, group: Group): "group" | "thread" | null {
  const muted = readMuted();
  if (group && muted.includes(groupKey(group))) return "group";
  return muted.includes(scopedThreadKey(ref)) ? "thread" : null;
}

/** Mutes the thread, or lifts what mutes it. */
export function toggleMute(ref: ScopedThreadRef, group: Group) {
  toggle(group && readMute(ref, group) === "group" ? groupKey(group) : scopedThreadKey(ref));
}

export const toggleGroupMute = (group: NonNullable<Group>) => toggle(groupKey(group));

export function useThreadMuted(ref: ScopedThreadRef) {
  return useAtomValue(mutedAtom).includes(scopedThreadKey(ref));
}

export function useGroupMuted(group: NonNullable<Group>) {
  return useAtomValue(mutedAtom).includes(groupKey(group));
}
