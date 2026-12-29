import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ProjectIconColor } from "@t3tools/contracts/project";
import { useAtomValue } from "@effect/atom-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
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
import { projectIconTintClassName } from "../../projectIconColors";
import { animateSidebarLayoutChanges } from "../Sidebar.logic";
import { resolveHeadingStatus } from "./SidebarThreadGroup";
import {
  PANE_OVER_CLASS_NAME,
  resolveThreadStatusPresentation,
  SIDEBAR_GROUP_DRAG_OFFSET,
  SIDEBAR_SORTABLE_DRAG_DISABLED,
  ThreadRenameInput,
  TopStatusIcon,
} from "./SidebarThreadRow";

const paneShellsAtom = Atom.family((threads: readonly ScopedThreadRef[]) =>
  Atom.make((get) =>
    threads.flatMap((ref) => get(environmentThreadShells.quietThreadShellAtom(ref)) ?? []),
  ),
);

/** A saved pane's row. Its chats have the rows below it, and a chat dropped on any of them joins. */
export function SidebarPaneHeading(props: {
  paneId: string;
  rowId: string;
  parentRow: string | undefined;
  /** The heading of the thread group the pane sits in. */
  groupRow: string | undefined;
  activeGroup: boolean;
  /** No row of the group follows the pane. */
  endsGroup: boolean;
  groupTint: ProjectIconColor | undefined;
  followsGroupDrag: boolean;
  /** A dragged chat would join the pane. */
  over: boolean;
}) {
  const { setNodeRef, transform, transition } = useSortable({
    id: props.rowId,
    disabled: SIDEBAR_SORTABLE_DRAG_DISABLED,
    animateLayoutChanges: animateSidebarLayoutChanges,
  });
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
    if (pane.threads.length === 0) updatePane(pane.id, { collapsed: !pane.collapsed });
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
        { id: "delete", label: gt`Delete pane`, icon: "trash", destructive: true },
      ],
      { x: event.clientX, y: event.clientY },
      contextMenuSourceOf(event),
    );
    if (clicked === "rename") setDraft(pane.name);
    else if (clicked === "delete") removePane(pane.id);
  };
  const Icon = pane.stacked ? Rows2Icon : Columns2Icon;
  const empty = pane.threads.length === 0;
  return (
    <li
      ref={setNodeRef}
      data-pane-group={props.groupRow}
      data-testid="sidebar-pane"
      className={cn(
        "relative list-none",
        props.groupRow && "ps-5",
        props.followsGroupDrag && "z-20 bg-sidebar",
        props.over && cn("rounded-t-md", (empty || pane.collapsed) && "rounded-b-md"),
        props.over && PANE_OVER_CLASS_NAME,
        props.groupTint &&
          cn(
            "isolate before:absolute before:inset-x-0 before:-top-px before:bottom-0 before:-z-10",
            props.endsGroup && "before:rounded-b-md",
            projectIconTintClassName(props.groupTint),
          ),
      )}
      style={{
        transform: props.followsGroupDrag
          ? `translate3d(0, var(${SIDEBAR_GROUP_DRAG_OFFSET}, 0px), 0)`
          : transform?.y === 0
            ? undefined
            : CSS.Translate.toString(transform),
        transition: props.followsGroupDrag ? "none" : transition,
      }}
      onContextMenu={(event) => void showMenu(event)}
    >
      {props.groupRow ? (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute start-3 -top-px bottom-0 w-2 text-sidebar-foreground",
            props.activeGroup ? "opacity-40" : "opacity-20",
          )}
        >
          {props.endsGroup ? null : (
            <span className="absolute inset-y-0 start-0 border-s border-current" />
          )}
          <span className="absolute start-0 top-0 h-[calc(--spacing(4.5)+1px)] w-full rounded-es border-s border-b border-current" />
        </span>
      ) : null}
      <div
        className={cn(
          "flex h-9 items-center rounded-md text-sm hover:bg-sidebar-row-hover",
          active ? "text-sidebar-foreground" : "text-sidebar-foreground/75",
        )}
      >
        <button
          type="button"
          aria-label={pane.collapsed ? gt`Expand pane` : gt`Collapse pane`}
          aria-expanded={!pane.collapsed}
          className="flex h-full shrink-0 cursor-pointer items-center ps-1.5 pe-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={() => updatePane(pane.id, { collapsed: !pane.collapsed })}
        >
          <ChevronDownIcon
            className={cn("size-3 text-icon-muted", pane.collapsed && "-rotate-90")}
          />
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
      {empty && !pane.collapsed ? (
        <p className="ps-11 pb-2 text-xs text-secondary-label">{gt`Drag chats here`}</p>
      ) : null}
    </li>
  );
}
