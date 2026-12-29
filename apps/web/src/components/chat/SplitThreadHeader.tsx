import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react";
import { ArrowUpRightIcon, XIcon } from "lucide-react";

import { isElectron } from "../../env";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { cn } from "../../lib/utils";
import { readNewThreadProjectRef } from "../../lib/newThreadProject";
import { useProject } from "../../state/entities";
import { closeSplit } from "../../threadSplitStore";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "../../workspaceTitlebar";
import { startNewThreadForProject } from "../ChatView.logic";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ChatHeader } from "./ChatHeader";
import type { useSplitChat } from "./useSplitChat";

/** The title bar of a split chat that is not the main one, laid out like the main chat's. */
export function SplitThreadHeader({
  main,
  threadRef,
  chat: { shell, unavailable, title, open },
  start,
  end,
  rightPanelOpen,
}: {
  main: ScopedThreadRef;
  threadRef: ScopedThreadRef;
  chat: ReturnType<typeof useSplitChat>;
  start: boolean;
  end: boolean;
  rightPanelOpen: boolean;
}) {
  const gt = useGT();
  const projectRef = shell ? scopeProjectRef(shell.environmentId, shell.projectId) : null;
  const project = useProject(projectRef);
  const handleNewThread = useNewThreadHandler();
  const underWindowControls = end && !rightPanelOpen;
  return (
    <header
      data-chat-header
      className={cn(
        "relative flex h-[var(--workspace-topbar-height)] min-h-[var(--workspace-topbar-height)] shrink-0 items-center bg-background px-3 [&_[aria-current=page]]:text-muted-foreground [[data-panel-animations=true]_&]:motion-safe:transition-[padding-left] [[data-panel-animations=true]_&]:motion-safe:duration-(--panel-animation-duration) [[data-panel-animations=true]_&]:motion-safe:ease-out",
        isElectron && "drag-region",
        isElectron && underWindowControls && "wco:pr-(--workspace-native-controls-inset)",
        start && COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS,
      )}
    >
      {isElectron && underWindowControls ? (
        // The window's controls come earlier in the DOM, so this drag region would cover them.
        <span
          aria-hidden
          className="pointer-events-none fixed top-[var(--workspace-controls-top)] right-[var(--workspace-controls-right)] h-[var(--workspace-topbar-height)] w-28 [-webkit-app-region:no-drag]"
        />
      ) : null}
      <ChatHeader
        activeThreadEnvironmentId={threadRef.environmentId}
        activeThreadId={threadRef.threadId}
        activeThreadTitle={title}
        isServerThread={shell !== null && !unavailable}
        activeProject={project}
        originTitle={null}
        originDescription={null}
        onOpenOrigin={open}
        rightPanelOpen={false}
        onNewThreadInProject={() =>
          void startNewThreadForProject(
            projectRef && readNewThreadProjectRef(projectRef),
            handleNewThread,
          )
        }
        splitActions={
          <>
            {unavailable ? null : (
              <SharedTooltipTrigger
                render={
                  <Button
                    variant="ghost-muted"
                    size="icon-xs"
                    aria-label={gt`Open in main view`}
                    onClick={open}
                  >
                    <ArrowUpRightIcon />
                  </Button>
                }
                label={gt`Open in main view`}
                side="bottom"
              />
            )}
            <Button
              variant="ghost-muted"
              size="icon-xs"
              aria-label={gt`Close`}
              onClick={() => closeSplit(main, threadRef)}
            >
              <XIcon />
            </Button>
          </>
        }
      />
    </header>
  );
}
