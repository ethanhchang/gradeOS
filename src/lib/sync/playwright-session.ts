import "server-only";
/**
 * User-initiated, local Playwright browser session.
 *
 * Security properties:
 * - A visible (headed) Chromium window is launched on the user's own computer.
 *   No remote-debugging port is opened and no remote browser is exposed.
 * - A fresh, non-persistent browser context is used: cookies live only in
 *   memory for this session and are discarded when the window closes.
 * - The user types their credentials directly into Microsoft / ClassLink.
 *   GradeOS never fills, reads, or stores passwords or MFA codes, and does not
 *   subscribe to network traffic. It only reads page URLs to track progress.
 * - Only Infinite Campus grade data is read, and only when the user asks.
 * - The browser is closed after import, cancellation, failure, or timeout.
 */
import type { Browser, BrowserContext, Page } from "playwright";
import type { ImportReport } from "@/lib/import/types";
import { SRVUSD_CLASSLINK_URL, isInfiniteCampusApp, stepFor, type FlowStep } from "./classlink";
import { importViaApi, importViaPageHtml } from "./infinite-campus";
import { SyncMachine, type SyncPhase } from "./state-machine";

const LOGIN_TIMEOUT_MS = 10 * 60 * 1000;

export interface SyncStatus {
  phase: SyncPhase;
  message: string;
  step: FlowStep | null;
  updatedAt: number;
  hasReport: boolean;
  /** Short, non-sensitive description of the active page (host only). */
  activeHost: string | null;
}

class PlaywrightSession {
  private machine = new SyncMachine();
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private step: FlowStep | null = null;
  private activeHost: string | null = null;
  private report: ImportReport | null = null;

  status(): SyncStatus {
    return {
      phase: this.machine.phase,
      message: this.machine.message,
      step: this.step,
      updatedAt: this.machine.updatedAt,
      hasReport: !!this.report,
      activeHost: this.activeHost,
    };
  }

  takeReport(): ImportReport | null {
    const r = this.report;
    this.report = null;
    return r;
  }

  async start(): Promise<SyncStatus> {
    if (!this.machine.terminal && this.machine.phase !== "IDLE") return this.status();
    if (this.machine.terminal) this.machine.reset();
    this.report = null;
    this.machine.transition("STARTING");

    if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
      this.machine.transition(
        "LOGIN_FAILED",
        "No desktop display is available to this server, so a sign-in window cannot be shown. Run GradeOS on your own computer (npm run dev) or use HTML import.",
      );
      return this.status();
    }

    try {
      const { chromium } = await import("playwright");
      this.browser = await chromium.launch({ headless: false, args: ["--no-first-run", "--no-default-browser-check"] });
      this.context = await this.browser.newContext({ viewport: null, acceptDownloads: false });
      this.browser.on("disconnected", () => this.onClosed());
      this.context.on("page", (p) => this.watchPage(p));
      const page = await this.context.newPage();
      this.watchPage(page);
      await page.goto(SRVUSD_CLASSLINK_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });
      this.machine.transition("WAITING_FOR_LOGIN");
      this.timer = setTimeout(() => void this.expire(), LOGIN_TIMEOUT_MS);
    } catch (e) {
      const msg = e instanceof Error && /Executable doesn't exist|browserType.launch/i.test(e.message)
        ? "Chromium for Playwright is not installed. Run `npx playwright install chromium` and try again."
        : "Could not open the sign-in window. Check your internet connection and try again.";
      this.machine.transition("LOGIN_FAILED", msg);
      await this.close();
    }
    return this.status();
  }

  private watchPage(page: Page) {
    const update = () => {
      const url = page.url();
      this.step = stepFor(url);
      try {
        this.activeHost = new URL(url).host;
      } catch {
        this.activeHost = null;
      }
      if (isInfiniteCampusApp(url) && this.machine.phase === "WAITING_FOR_LOGIN") {
        this.machine.transition("AUTHENTICATED");
      }
      // Redirected back to a login page after authenticating → session expired.
      if (this.machine.phase === "AUTHENTICATED" && (this.step === "microsoft" || this.step === "infinite-campus-login")) {
        this.machine.transition("WAITING_FOR_LOGIN", "Infinite Campus asked you to sign in again. Complete sign-in in the browser window.");
      }
    };
    page.on("framenavigated", (f) => {
      if (f === page.mainFrame()) update();
    });
    page.on("load", update);
  }

  private findCampusPage(): Page | null {
    const pages = this.context?.pages() ?? [];
    return [...pages].reverse().find((p) => isInfiniteCampusApp(p.url())) ?? null;
  }

  async importNow(): Promise<SyncStatus> {
    if (this.machine.phase !== "AUTHENTICATED" && this.machine.phase !== "IMPORT_FAILED") return this.status();
    const page = this.findCampusPage();
    if (!page) {
      this.machine.transition("IMPORT_FAILED", "No Infinite Campus tab is open. Open Infinite Campus from ClassLink, then try again.");
      return this.status();
    }
    if (this.machine.phase === "IMPORT_FAILED") this.machine.transition("AUTHENTICATED");
    this.machine.transition("IMPORTING");
    try {
      let report = await importViaApi(page).catch(() => null);
      if (!report) report = await importViaPageHtml(page);
      if (!report.stats.assignments) {
        this.machine.transition("IMPORT_FAILED");
        return this.status();
      }
      this.report = report;
      this.machine.transition("COMPLETE", `Found ${report.stats.assignments} assignments in ${report.stats.courses} course(s). Review the preview to finish.`);
      await this.close();
    } catch {
      if (!this.browser?.isConnected()) this.machine.transition("SESSION_EXPIRED");
      else this.machine.transition("IMPORT_FAILED");
    }
    return this.status();
  }

  async cancel(): Promise<SyncStatus> {
    if (!this.machine.terminal && this.machine.phase !== "IDLE") this.machine.transition("USER_CANCELLED");
    await this.close();
    return this.status();
  }

  /** Disconnect: close the browser and forget any in-memory session state. */
  async disconnect(): Promise<SyncStatus> {
    await this.close();
    this.report = null;
    this.machine.reset();
    this.step = null;
    this.activeHost = null;
    return this.status();
  }

  private async expire() {
    if (this.machine.phase === "WAITING_FOR_LOGIN" || this.machine.phase === "AUTHENTICATED") {
      this.machine.transition("SESSION_EXPIRED");
      await this.close();
    }
  }

  private onClosed() {
    if (!this.machine.terminal && this.machine.phase !== "IDLE" && this.machine.phase !== "IMPORTING") {
      this.machine.transition("USER_CANCELLED", "The browser window was closed before import finished.");
    }
    this.browser = null;
    this.context = null;
  }

  private async close() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const b = this.browser;
    this.browser = null;
    this.context = null;
    if (b) await b.close().catch(() => undefined);
  }
}

const g = globalThis as unknown as { __gradeosSync?: PlaywrightSession };
export const syncSession: PlaywrightSession = g.__gradeosSync ?? (g.__gradeosSync = new PlaywrightSession());
