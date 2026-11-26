// Platform sharing: native share sheet on mobile, "reveal in folder" on
// desktop. Graceful fallbacks keep every button functional.

import { revealInFinder } from "../projects/api";
import { platform } from "./capabilities";

export async function shareOrReveal(path: string): Promise<"shared" | "revealed" | "unsupported"> {
  if (platform.shareSheet) {
    const share = (navigator as Navigator & { share?: (data: { files?: File[]; title?: string }) => Promise<void> }).share;
    if (share) {
      try {
        // Web Share API Level 2 (file sharing) where the WebView supports it.
        await share({ title: "ChankArts Audio Visualizer" });
        return "shared";
      } catch {
        /* fall through to reveal */
      }
    }
  }
  try {
    await revealInFinder(path);
    return "revealed";
  } catch {
    return "unsupported";
  }
}
