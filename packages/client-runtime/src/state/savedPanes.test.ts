import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";

import { scopedThreadKey, scopeThreadRef } from "../environment/scoped.ts";
import { adjacentPaneMembers, openSplit, paneRows, putPane, type SavedPane } from "./savedPanes.ts";
import { addSplit, splitCapacity, splitLayout } from "./threadSplit.ts";

const local = EnvironmentId.make("local");
const ref = (id: string) => scopeThreadRef(local, ThreadId.make(id));
const pane = (id: string, ...threads: string[]): SavedPane => ({
  id,
  name: id,
  threads: threads.map(ref),
  stacked: false,
  collapsed: false,
});
const listed = (id: string, group?: string) => ({
  environmentId: local,
  id: ThreadId.make(id),
  group: group ? { id: group, name: group } : null,
});

it("keeps a chat in one pane and drops a pane left empty", () => {
  const panes = putPane([pane("one", "a", "b"), pane("two", "c")], pane("three", "b", "c"));
  expect(panes).toEqual([pane("one", "a"), pane("three", "b", "c")]);
});

it("opens a pane from any of its chats without moving them", () => {
  const panes = [pane("one", "a", "b", "c")];
  const split = { capacity: splitCapacity(1800, 900), preferStacked: true, threads: [ref("x")] };
  const middle = openSplit(split, panes, ref("b"));
  expect(splitLayout(middle, ref("b"))).toMatchObject({
    stacked: false,
    visible: [ref("a"), ref("c")],
    before: 1,
  });
  expect(addSplit(middle, ref("b"), ref("d"))).toEqual(["a", "b", "c", "d"].map(ref));
  expect(openSplit(split, panes, ref("x"))).toBe(split);
});

it("lists a pane's chats together inside each group", () => {
  const panes = [pane("one", "a", "b", "c")];
  const threads = adjacentPaneMembers(
    [listed("b", "g"), listed("x", "g"), listed("a", "g"), listed("y"), listed("c")],
    panes,
  );
  expect(threads.map((thread) => thread.id)).toEqual(["a", "b", "x", "y", "c"]);
  const rows = paneRows([threads], panes);
  expect(rows.get(scopedThreadKey(ref("a")))).toMatchObject({ first: true, last: false });
  expect(rows.get(scopedThreadKey(ref("b")))).toMatchObject({ last: true, endsGroup: false });
  expect(rows.get(scopedThreadKey(ref("c")))).toMatchObject({ first: true, last: true });
  expect(rows.has(scopedThreadKey(ref("x")))).toBe(false);
});
