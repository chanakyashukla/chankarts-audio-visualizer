import React from "react";
import { AppShell } from "./app/AppShell";
import { LiveOutputStage } from "./live/OutputStage";

export function App(): React.ReactElement {
  // The projector output window renders visuals only - no app chrome.
  const isLiveOutput = window.location.search.includes("output=live");
  return isLiveOutput ? <LiveOutputStage /> : <AppShell />;
}
