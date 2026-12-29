import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import * as Atom from "effect/reactivity/Atom";
import { useGT } from "gt-react";
import { ChevronDownIcon, Columns2Icon, Rows2Icon } from "lucide-react";
import { type MouseEvent, useState } from "react";

import { useShownThreadRouteTarget } from "../../hooks/useShownThreadRouteTarget";
import { cn } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import { environmentThreadShells } from "../../state/threads";
import { textDirection } from "../../textDirection";
import { buildThreadRouteParams } from "../../threadRoutes";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { removePane, unnamedPaneAtom, updatePane, useSavedPanes } from "../../threadSplitStore";
import { useUiStateStore } from "../../uiStateStore";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { resolveHeadingStatus } from "./SidebarThreadGroup";
import {
  resolveThreadStatusPresentation,
  ThreadRenameInput,
  TopStatusIcon,
} from "./SidebarThreadRow";

const paneShellsAtom = Atom.family((threads: readonly ScopedThreadRef[]) =>
  Atom.make((get) =>
    threads.flatMap((ref) => get(environmentThreadShells.quietThreadShellAtom(ref)) ?? []),
  ),
);

/** A saved pane's row. It is drawn inside the row of the pane's first chat, so drags carry it. */
export function SidebarPaneHeading(props: {
  paneId: string;
  rowId: string;
  parentRow: string | undefined;
}) {
  const pane = useSavedPanes().find((item) => item.id === props.paneId);
  const gt = useGT();
  const navigate = useNavigate();
  const target = useShownThreadRouteTarget().shownTarget;
  const unnamed = useAtomValue(unnamedPaneAtom) === props.paneId;
  const [edited, setDraft] = useState<string | null>(null);
  const draft = edited ?? (unnamed ? (pane?.name ?? null) : null);
  const stopNaming = () => {
    setDraft(null);
    if (unnamed) appAtomRegistry.set(unnamedPaneAtom, null);
  };
  const members = useAtomValue(paneShellsAtom(pane?.threads ?? []));
  const localLastVisitedAtById = useUiStateStore((state) =>
    pane?.collapsed ? state.threadLastVisitedAtById : null,
  );
  if (!pane) return null;
  const openKey = target?.kind === "server" ? scopedThreadKey(target.threadRef) : null;
  const active = pane.threads.some((ref) => scopedThreadKey(ref) === openKey);
  const headingStatus = localLastVisitedAtById
    ? resolveHeadingStatus(members, localLastVisitedAtById)
    : null;
  const status = headingStatus
    ? resolveThreadStatusPresentation(gt, { ...headingStatus, woke: false })
    : null;
  const open = () => {
    const first = members.find((thread) => thread.archivedAt === null && thread.deletedAt == null);
    if (active || !first) return;
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams({ environmentId: first.environmentId, threadId: first.id }),
    });
  };
  const showMenu = async (event: MouseEvent) => {
    event.preventDefault();
    const clicked = await readLocalApi()?.contextMenu.show(
      [
        { id: "rename", label: gt`Rename pane`, icon: "pencil" },
        { id: "remove", label: gt`Remove pane` },
      ],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    );
    if (clicked === "rename") setDraft(pane.name);
    else if (clicked === "remove") removePane(pane.id);
  };
  const Icon = pane.stacked ? Rows2Icon : Columns2Icon;
  return (
    <div
      className={cn(
        "flex h-9 items-center rounded-md text-sm hover:bg-sidebar-row-hover",
        active ? "text-sidebar-foreground" : "text-sidebar-foreground/75",
      )}
      // The chat's row owns dragging, and a drag from here would move only that chat.
      onPointerDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => void showMenu(event)}
    >
      <button
        type="button"
        aria-label={pane.collapsed ? gt`Expand pane` : gt`Collapse pane`}
        aria-expanded={!pane.collapsed}
        className="flex h-full shrink-0 cursor-pointer items-center ps-1.5 pe-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={() => updatePane(pane.id, { collapsed: !pane.collapsed })}
      >
        <ChevronDownIcon className={cn("size-3 text-icon-muted", pane.collapsed && "-rotate-90")} />
      </button>
      {draft === null ? (
        <button
          type="button"
          data-sidebar-row={props.rowId}
          data-sidebar-parent={props.parentRow}
          data-testid="sidebar-pane-heading"
          className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md ps-1 pe-2.5 text-start font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={open}
          onDoubleClick={() => setDraft(pane.name)}
        >
          <Icon aria-hidden className="size-3.5 shrink-0 text-icon-muted" />
          <span className="min-w-0 flex-1 truncate" dir={textDirection(pane.name)}>
            {pane.name}
          </span>
          {status ? (
            <>
              <TopStatusIcon icon={status.icon} className={status.className} />
              <span className="sr-only">{status.label}</span>
            </>
          ) : pane.collapsed ? (
            <span className="text-xs font-normal text-secondary-label tabular-nums">
              {pane.threads.length}
            </span>
          ) : null}
        </button>
      ) : (
        // As a sidebar row, the field keeps focus when the pane's chat opens.
        <div data-sidebar-row={props.rowId} className="flex min-w-0 flex-1">
          <ThreadRenameInput
            title={draft}
            label={gt`Pane name`}
            className="me-2"
            onTitleChange={setDraft}
            onCommit={() => {
              if (draft.trim()) updatePane(pane.id, { name: draft.trim() });
              stopNaming();
            }}
            onCancel={stopNaming}
          />
        </div>
      )}
    </div>
  );
}
