import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";

async function clean(page: Page) {
  await page.goto("/");
  await page.request.delete("/api/workspace", { headers: { "x-gradeos": "1", origin: new URL(page.url()).origin } });
  await page.evaluate(() => localStorage.clear());
}

async function loadDemo(page: Page) {
  await clean(page);
  await page.goto("/");
  await page.getByRole("button", { name: /Try demo data/ }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByText("AP Calculus BC").first()).toBeVisible();
}

test("demo → what-if edit → persists across reload → undo", async ({ page }) => {
  await loadDemo(page);
  await page.getByText("AP Calculus BC").first().click();
  await page.waitForURL(/\/courses\//);
  const earned = page.getByLabel(/^Earned points for /).first();
  const original = await earned.inputValue();
  await earned.fill("0");
  await expect(page.getByText(/Scratchpad/).first()).toBeVisible();
  // Undo restores the actual score (Ctrl+Z outside a text field)
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("Control+z");
  await expect(earned).toHaveValue(original);
  await page.keyboard.press("Control+Shift+z");
  await expect(earned).toHaveValue("0");
  // Autosave, then reload: the what-if value persists
  await expect(page.getByRole("status").filter({ hasText: /^Saved/ })).toBeVisible({ timeout: 15_000 });
  await page.reload();
  await expect(page.getByLabel(/^Earned points for /).first()).toHaveValue("0");
});

test("HTML import shows a preview before saving and never runs scripts", async ({ page }) => {
  await clean(page);
  let dialogs = 0;
  page.on("dialog", (d) => { dialogs++; void d.dismiss(); });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "gradeos-")), "grades.html");
  fs.writeFileSync(file, `<!doctype html><html><body><script>alert('x')</script>
<h2 class="course-name">AP Biology - Period 2</h2>
<table><caption>Category Weights</caption><tr><th>Category</th><th>Weight</th></tr><tr><td>Tests</td><td>60%</td></tr><tr><td>Labs</td><td>40%</td></tr></table>
<h3>Tests</h3><table><tr><th>Assignment</th><th>Due</th><th>Score</th></tr><tr><td>Unit 1 Test</td><td>09/12/2026</td><td>45/50</td></tr></table>
<h3>Labs</h3><table><tr><th>Assignment</th><th>Due</th><th>Score</th></tr><tr><td>Enzyme Lab <img src=x onerror="alert(1)"></td><td>09/20/2026</td><td>18/20</td></tr></table></body></html>`);
  await page.goto("/import");
  await page.getByRole("tab", { name: "HTML" }).click();
  await page.getByTestId("file-input").first().setInputFiles(file);
  await expect(page.getByRole("button", { name: /Import 2 assignments/ })).toBeVisible();
  await expect(page.getByText("AP Biology").first()).toBeVisible();
  await page.getByRole("button", { name: /Import 2 assignments/ }).click();
  await page.goto("/courses");
  await expect(page.getByText("AP Biology").first()).toBeVisible();
  expect(dialogs).toBe(0);
});

test("heatmap click applies both scores and can be undone", async ({ page }) => {
  await loadDemo(page);
  await page.goto("/heatmap");
  await page.getByLabel("Assignment 1 (horizontal)").selectOption({ label: "Unit 4 Test · Tests" });
  await page.getByLabel("Assignment 2 (vertical)").selectOption({ label: "Quiz 6 · Quizzes" });
  const canvas = page.getByRole("application");
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  await canvas.click({ position: { x: box.width * 0.6, y: box.height * 0.4 } });
  const toast = page.getByText(/^Applied /);
  await expect(toast).toBeVisible();
  const redo = page.getByRole("banner").getByRole("button", { name: "Redo" });
  await expect(redo).toBeDisabled();
  await toast.locator("..").locator("..").getByRole("button", { name: "Undo" }).click();
  await expect(redo).toBeEnabled();
});

test("API rejects requests without the app header", async ({ request }) => {
  const r = await request.get("/api/workspace");
  expect(r.status()).toBe(403);
});
