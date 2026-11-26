// First-run onboarding state. Stored separately from project data so
// reinstalling or resetting onboarding never touches user work.

import type { AppPaths } from "../types";
import { joinPath, readTextFile, writeTextFile } from "../projects/api";

export interface OnboardingState {
  completed: boolean;
  skipped: boolean;
  completedAt: string | null;
  tourCompleted: boolean;
  sampleProjectOffered: boolean;
}

const DEFAULT_STATE: OnboardingState = {
  completed: false,
  skipped: false,
  completedAt: null,
  tourCompleted: false,
  sampleProjectOffered: false,
};

function onboardingFile(paths: AppPaths): string {
  return joinPath(paths.data, "onboarding.json");
}

export async function loadOnboarding(paths: AppPaths): Promise<OnboardingState> {
  try {
    const raw = JSON.parse(await readTextFile(onboardingFile(paths))) as Partial<OnboardingState>;
    return { ...DEFAULT_STATE, ...raw };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export async function saveOnboarding(
  paths: AppPaths,
  state: Partial<OnboardingState>,
): Promise<OnboardingState> {
  const next: OnboardingState = { ...(await loadOnboarding(paths)), ...state };
  await writeTextFile(onboardingFile(paths), JSON.stringify(next, null, 2)).catch(
    () => undefined,
  );
  return next;
}

/** Reset onboarding without touching projects or preferences. */
export async function replayOnboarding(paths: AppPaths): Promise<OnboardingState> {
  return saveOnboarding(paths, {
    completed: false,
    skipped: false,
    completedAt: null,
    tourCompleted: false,
    sampleProjectOffered: false,
  });
}

export function firstRunPending(state: OnboardingState): boolean {
  return !state.completed && !state.skipped;
}
