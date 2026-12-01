// Version display test: the fallback constant must always match the real
// application version in the manifests.

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { APP_VERSION } from "../src/version";

describe("version display", () => {
  it("fallback version matches package.json", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
    expect(APP_VERSION).toBe(pkg.version);
  });

  it("fallback version matches the Tauri config", () => {
    const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")) as {
      version: string;
    };
    expect(APP_VERSION).toBe(conf.version);
  });

  it("version is a real release number", () => {
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
