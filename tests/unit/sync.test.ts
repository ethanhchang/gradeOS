import { describe, expect, it } from "vitest";
import { SyncMachine, canTransition } from "@/lib/sync/state-machine";
import { stepFor, isInfiniteCampusApp } from "@/lib/sync/classlink";

describe("sync state machine", () => {
  it("follows the happy path", () => {
    const m = new SyncMachine();
    for (const p of ["STARTING", "WAITING_FOR_LOGIN", "AUTHENTICATED", "IMPORTING", "COMPLETE"] as const) expect(m.transition(p)).toBe(true);
    expect(m.terminal).toBe(true);
  });
  it("rejects invalid transitions", () => {
    const m = new SyncMachine();
    expect(m.transition("IMPORTING")).toBe(false);
    expect(m.phase).toBe("IDLE");
    expect(canTransition("WAITING_FOR_LOGIN", "COMPLETE")).toBe(false);
  });
  it("handles failure states", () => {
    const m = new SyncMachine();
    m.transition("STARTING");
    m.transition("WAITING_FOR_LOGIN");
    expect(m.transition("SESSION_EXPIRED")).toBe(true);
    expect(m.transition("STARTING")).toBe(true);
    expect(m.transition("USER_CANCELLED")).toBe(true);
  });
});

describe("ClassLink / IC URL detection", () => {
  it.each([
    ["https://classlink.srvusd.net/", "classlink"],
    ["https://launchpad.classlink.com/srvusd", "classlink"],
    ["https://login.microsoftonline.com/common/oauth2", "microsoft"],
    ["https://srvusd.infinitecampus.org/campus/SSO/srvusd/portal/students", "infinite-campus-login"],
    ["https://srvusd.infinitecampus.org/campus/nav-wrapper/student/portal/student/grades", "infinite-campus"],
    ["https://evil.example.com/campus/", "other"],
    ["https://infinitecampus.org.evil.com/campus/", "other"],
  ])("%s → %s", (u, s) => expect(stepFor(u)).toBe(s));
  it("IC app detection rejects login pages", () => {
    expect(isInfiniteCampusApp("https://x.infinitecampus.org/campus/portal/students/srvusd.jsp")).toBe(false);
    expect(isInfiniteCampusApp("https://x.infinitecampus.org/campus/apps/portal/student/grades")).toBe(true);
  });
});
