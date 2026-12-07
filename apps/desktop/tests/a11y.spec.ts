import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const themes = ["light", "dark"] as const;

test.describe("mesa a11y smoke", () => {
  for (const theme of themes) {
    test(`sin violaciones serias en tema ${theme}`, async ({ page }) => {
      await page.addInitScript((t) => {
        localStorage.setItem("visualmanual-theme", t);
      }, theme);
      await page.goto("/");
      await expect(page.locator("#app")).toBeVisible();
      // Estado de ejemplo: pendiente + alerta visible.
      await page.evaluate(() => {
        const stage = document.getElementById("stage");
        if (stage) stage.dataset.uiState = "pending";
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
});
