/**
 * Synchronization state machine.
 *
 * IDLE → STARTING → WAITING_FOR_LOGIN → AUTHENTICATED → IMPORTING → COMPLETE
 * Failure / exit states: LOGIN_FAILED, SESSION_EXPIRED, IMPORT_FAILED, USER_CANCELLED
 */
export type SyncPhase =
  | "IDLE"
  | "STARTING"
  | "WAITING_FOR_LOGIN"
  | "AUTHENTICATED"
  | "IMPORTING"
  | "COMPLETE"
  | "LOGIN_FAILED"
  | "SESSION_EXPIRED"
  | "IMPORT_FAILED"
  | "USER_CANCELLED";

export const TERMINAL: ReadonlySet<SyncPhase> = new Set(["COMPLETE", "LOGIN_FAILED", "SESSION_EXPIRED", "IMPORT_FAILED", "USER_CANCELLED"]);

const TRANSITIONS: Record<SyncPhase, SyncPhase[]> = {
  IDLE: ["STARTING"],
  STARTING: ["WAITING_FOR_LOGIN", "LOGIN_FAILED", "USER_CANCELLED"],
  WAITING_FOR_LOGIN: ["AUTHENTICATED", "LOGIN_FAILED", "SESSION_EXPIRED", "USER_CANCELLED"],
  AUTHENTICATED: ["IMPORTING", "SESSION_EXPIRED", "USER_CANCELLED", "WAITING_FOR_LOGIN"],
  IMPORTING: ["COMPLETE", "IMPORT_FAILED", "SESSION_EXPIRED", "USER_CANCELLED", "AUTHENTICATED"],
  COMPLETE: ["IDLE", "STARTING"],
  LOGIN_FAILED: ["IDLE", "STARTING"],
  SESSION_EXPIRED: ["IDLE", "STARTING"],
  IMPORT_FAILED: ["IDLE", "STARTING", "AUTHENTICATED"],
  USER_CANCELLED: ["IDLE", "STARTING"],
};

export function canTransition(from: SyncPhase, to: SyncPhase): boolean {
  return TRANSITIONS[from].includes(to);
}

export const PHASE_MESSAGES: Record<SyncPhase, string> = {
  IDLE: "Not connected.",
  STARTING: "Opening a secure browser window on this computer…",
  WAITING_FOR_LOGIN: "Sign in through SRVUSD ClassLink in the browser window, then open Infinite Campus. GradeOS never sees your password.",
  AUTHENTICATED: "Signed in to Infinite Campus. Open your Grades page, then choose “Import grades”.",
  IMPORTING: "Reading your grades…",
  COMPLETE: "Import finished. The browser window has been closed.",
  LOGIN_FAILED: "Sign-in could not be completed.",
  SESSION_EXPIRED: "The sign-in window timed out or the session expired. Start again when ready.",
  IMPORT_FAILED: "Grades could not be read automatically. Try opening the Grades page and importing again, or use HTML import.",
  USER_CANCELLED: "Cancelled. The browser window has been closed.",
};

export class SyncMachine {
  phase: SyncPhase = "IDLE";
  message: string = PHASE_MESSAGES.IDLE;
  updatedAt = Date.now();
  readonly history: { phase: SyncPhase; at: number }[] = [];

  transition(to: SyncPhase, message?: string): boolean {
    if (!canTransition(this.phase, to)) return false;
    this.phase = to;
    this.message = message ?? PHASE_MESSAGES[to];
    this.updatedAt = Date.now();
    this.history.push({ phase: to, at: this.updatedAt });
    if (this.history.length > 50) this.history.shift();
    return true;
  }

  reset() {
    this.phase = "IDLE";
    this.message = PHASE_MESSAGES.IDLE;
    this.updatedAt = Date.now();
  }

  get terminal() {
    return TERMINAL.has(this.phase);
  }
}
