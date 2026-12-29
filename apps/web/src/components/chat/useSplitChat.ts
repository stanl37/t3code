import { threadKey } from "@t3tools/client-runtime/state/entities";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useNavigate } from "@tanstack/react-router";
import { useGT } from "gt-react";

import { useHiddenThreadKeys, useQuietThreadShell } from "../../state/entities";
import { useEnvironmentConnected } from "../../state/environments";
import { buildThreadRouteParams } from "../../threadRoutes";

/** What a split chat's header shows, and how to make it the main chat. */
export function useSplitChat(threadRef: ScopedThreadRef) {
  const gt = useGT();
  const navigate = useNavigate();
  const shell = useQuietThreadShell(threadRef);
  const hidden = useHiddenThreadKeys().has(threadKey(threadRef));
  const connected = useEnvironmentConnected(threadRef.environmentId);
  const unavailable = hidden || !connected || shell?.archivedAt != null || shell?.deletedAt != null;
  return {
    shell,
    unavailable,
    title: unavailable ? gt`Thread unavailable` : shell?.title || gt`Untitled thread`,
    open: () =>
      void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) }),
  };
}
