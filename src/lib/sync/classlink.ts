/**
 * SRVUSD sign-in flow (verified from district help pages, Dec 2026):
 *   1. Students open the district ClassLink portal at classlink.srvusd.net.
 *   2. They choose "Sign in with Microsoft" and sign in with
 *      <studentID>@students.srvusd.net (Microsoft may prompt for MFA).
 *   3. From the ClassLink launchpad they open the Infinite Campus app, which
 *      redirects (often in a new tab) to the district's *.infinitecampus.org host.
 *
 * GradeOS only opens step 1 and observes URLs to know which step the user is
 * on. It never types into, reads, or stores anything from login forms.
 */
export const SRVUSD_CLASSLINK_URL = "https://classlink.srvusd.net";

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export const isClassLink = (url: string) => /(^|\.)classlink\.(com|srvusd\.net)$/.test(hostOf(url)) || hostOf(url) === "classlink.srvusd.net";
export const isMicrosoftLogin = (url: string) => /(^|\.)(login\.microsoftonline\.com|login\.live\.com|microsoft\.com)$/.test(hostOf(url));
export const isInfiniteCampusHost = (url: string) => /(^|\.)infinitecampus\.(org|com)$/.test(hostOf(url));

/** Inside the authenticated IC app (not its login / SSO landing pages). */
export function isInfiniteCampusApp(url: string): boolean {
  if (!isInfiniteCampusHost(url)) return false;
  try {
    const u = new URL(url);
    const p = u.pathname.toLowerCase();
    if (/login|logoff|logout|sso|saml|portal\/students\/[^/]+\.jsp$/.test(p) && !/nav-wrapper|apps\//.test(p)) return false;
    return p.startsWith("/campus/");
  } catch {
    return false;
  }
}

export type FlowStep = "classlink" | "microsoft" | "infinite-campus-login" | "infinite-campus" | "other";

export function stepFor(url: string): FlowStep {
  if (isInfiniteCampusApp(url)) return "infinite-campus";
  if (isInfiniteCampusHost(url)) return "infinite-campus-login";
  if (isMicrosoftLogin(url)) return "microsoft";
  if (isClassLink(url)) return "classlink";
  return "other";
}
