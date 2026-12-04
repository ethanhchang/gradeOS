/**
 * Hosted (browser-only) mode, used when GradeOS is deployed as a website.
 *
 * In this mode the app never talks to a server about grades: data lives only
 * in the visitor's browser, files are parsed in the browser, and features
 * that need a local server (Connect, the SQLite database) are unavailable.
 * Enabled at build time with GRADEOS_HOSTED=1 (automatic on Vercel).
 */
export const HOSTED = process.env.NEXT_PUBLIC_GRADEOS_HOSTED === "1";
