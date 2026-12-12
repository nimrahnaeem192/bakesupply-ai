import { expect, test } from "@playwright/test";

test.describe("BakeSupply AI UI & Auth Guards", () => {
  test("landing page renders brand identity, palette, and supplier calls to action", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("BakeSupply AI").first()).toBeVisible();
    await expect(
      page.getByText("Your AI Purchasing Assistant for Bakery Supplies", { exact: true })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Register Supplier" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "See a live portal" }).first()).toBeVisible();

    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bodyBg).toBe("rgb(247, 242, 236)"); // #F7F2EC Warm Cream
  });

  test("unauthenticated access to supplier dashboard redirects to /login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Sign in to BakeSupply AI" })).toBeVisible();
  });

  test("supplier onboarding page renders all required business and chatbot fields", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page.getByText("Supplier Workspace Onboarding")).toBeVisible();
    await expect(page.getByLabel("Business Name *")).toBeVisible();
    await expect(page.getByLabel("Owner Full Name *")).toBeVisible();
    await expect(page.getByLabel("Website URL (for Olostep Discovery)")).toBeVisible();
    await expect(page.getByLabel("Chatbot Display Name")).toBeVisible();
  });

  test("protected supplier API rejects unauthenticated requests with 401", async ({ request }) => {
    const res = await request.get("/api/supplier/overview");
    expect(res.status()).toBe(401);
  });

  test("health endpoint reports integration modes truthfully", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const json = await res.json();
    expect(json.service).toBe("BakeSupply AI");
    expect(json.integrations).toHaveProperty("olostep");
    expect(json.integrations).toHaveProperty("gemini");
  });
});
