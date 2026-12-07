import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const themes = ["light", "dark"] as const;

test.describe("mesa v2", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("ilutex-ui", "v2");
    });
  });

  for (const theme of themes) {
    test(`axe sin violaciones serias (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem("visualmanual-theme", t);
      }, theme);
      await page.goto("/v2.html?ui=v2");
      await expect(page.locator("#app")).toBeVisible();
      await page.evaluate(() => {
        const alert = document.getElementById("error-alert");
        if (alert) {
          alert.hidden = false;
          const title = document.getElementById("error-title");
          if (title) title.textContent = "Sin permiso para el teclado";
        }
      });
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa"])
        .analyze();
      const serious = results.violations.filter((v) =>
        ["serious", "critical"].includes(v.impact || ""),
      );
      expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
    });
  }

  test("objetivos táctiles ≥ 24 px en acciones", async ({ page }) => {
    await page.goto("/v2.html?ui=v2");
    const box = await page.locator("#btn-apply").boundingBox();
    expect(box).toBeTruthy();
    expect(box!.height).toBeGreaterThanOrEqual(24);
    expect(box!.width).toBeGreaterThanOrEqual(24);
  });

  test("hex inválido muestra error enlazado", async ({ page }) => {
    await page.goto("/v2.html?ui=v2");
    await page.locator("#hex-input").fill("notahex");
    await page.locator("#hex-input").press("Tab");
    await expect(page.locator("#hex-error")).toBeVisible();
  });
});
