import { useAtomValue } from "@effect/atom-react";
import { findPane } from "@t3tools/client-runtime/state/saved-panes";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadGroup } from "@t3tools/contracts/orchestrationV2";
import { Columns2Icon, Rows2Icon } from "lucide-react";
import type { ReactNode } from "react";

import { useQuietThreadShellSelector } from "../../state/entities";
import { serverEnvironment } from "../../state/server";
import { textDirection } from "../../textDirection";
import { useSavedPanes } from "../../threadSplitStore";
import { ThreadGroupIcon } from "../ProjectFavicon";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import {
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
  WorkspaceBreadcrumbText,
} from "../WorkspaceBreadcrumb";

/** The group and the saved pane a chat sits in, ahead of its project in the header. */
export function ThreadPlaceCrumbs(props: {
  threadRef: ScopedThreadRef;
  /** The group a draft starts its thread in. */
  draftGroup?: ThreadGroup | undefined;
}) {
  const threadGroup = useQuietThreadShellSelector(props.threadRef, (shell) => shell?.group);
  const groupsEnabled = useAtomValue(
    serverEnvironment.threadGroupsEnabledAtom(props.threadRef.environmentId),
  );
  const group = groupsEnabled ? (threadGroup ?? props.draftGroup) : undefined;
  const pane = findPane(useSavedPanes(), props.threadRef);
  const PaneIcon = pane?.stacked ? Rows2Icon : Columns2Icon;
  return (
    <>
      {group ? (
        <PlaceCrumb
          name={group.name}
          icon={<ThreadGroupIcon icon={group.icon} className="size-3.5 shrink-0" />}
        />
      ) : null}
      {pane ? (
        <PlaceCrumb
          name={pane.name}
          icon={<PaneIcon aria-hidden className="size-3.5 shrink-0" />}
        />
      ) : null}
    </>
  );
}

function PlaceCrumb({ name, icon }: { name: string; icon: ReactNode }) {
  return (
    <>
      {/* Cutting a short name saves no room, and "e…" says nothing. */}
      <WorkspaceBreadcrumbItem
        className={name.length > 8 ? "shrink-[3] @max-[25rem]/chat-header:shrink-0" : ""}
      >
        <SharedTooltipTrigger
          render={<span className="inline-flex min-w-0 max-w-full items-center gap-1.5" />}
          label={name}
        >
          {icon}
          <WorkspaceBreadcrumbText
            className="@max-[25rem]/chat-header:sr-only"
            dir={textDirection(name)}
          >
            {name}
          </WorkspaceBreadcrumbText>
        </SharedTooltipTrigger>
      </WorkspaceBreadcrumbItem>
      <WorkspaceBreadcrumbSeparator>
        <WorkspaceBreadcrumbText>/</WorkspaceBreadcrumbText>
      </WorkspaceBreadcrumbSeparator>
    </>
  );
}
