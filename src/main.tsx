import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { appendLog } from "./projects/api";
import "./design-system/styles.css";

// Breadcrumb for QA diagnostics (also proves the frontend executed).
void appendLog("[boot] frontend loaded");

window.addEventListener("error", (e) => {
  void appendLog(`[boot] window error: ${e.message}`);
});
window.addEventListener("unhandledrejection", (e) => {
  void appendLog(`[boot] unhandled rejection: ${String(e.reason)}`);
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
