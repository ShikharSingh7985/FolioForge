import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const fixture = (file: string) => fileURLToPath(new URL("../../backend/test/fixtures/" + file + ".pdf", import.meta.url));
const portfolio = (page: Page) => page.frameLocator('iframe[title="Generated portfolio"]');

async function upload(page: Page, name: string) {
  await page.getByLabel("Resume PDF", { exact: true }).setInputFiles(fixture(name));
  await page.getByRole("button", { name: "Generate portfolio" }).click();
}

function nextGeneration(page: Page) {
  return page.waitForResponse((response) =>
    response.url().endsWith("/api/portfolio/generate") && response.request().method() === "POST");
}

async function capture(page: Page, name: string, fullPage = false) {
  if (process.env.FOLIOFORGE_CAPTURE_SCREENSHOTS !== "1") return;
  const folder = new URL("../../docs/screenshots/", import.meta.url);
  await mkdir(fileURLToPath(folder), { recursive: true });
  await page.screenshot({ path: fileURLToPath(new URL(name + ".png", folder)), fullPage, animations: "disabled" });
}

test("real PDF upload, three iframe sizes, full preview and offline download", async ({ page, context }, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Upload your resume" })).toBeVisible();
  await capture(page, "upload");
  const result = nextGeneration(page);
  await upload(page, "software-engineer");
  expect((await (await result).json()).data.profile.name).toBe("Avery Rivera");
  await expect(page.getByRole("heading", { name: "Avery Rivera", exact: true })).toBeVisible();
  await expect(portfolio(page).getByRole("heading", { name: "Avery Rivera", exact: true })).toBeVisible();
  await expect(portfolio(page).getByRole("heading", { name: "Transit Tracker" })).toBeAttached();
  await expect(portfolio(page).getByRole("link", { name: /Repository/ })).toHaveAttribute("href", "https://github.com/avery-fixture/transit-tracker");
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-popups allow-popups-to-escape-sandbox");
  await capture(page, "preview");

  for (const [device, width] of [["Desktop", 1180], ["Tablet", 768], ["Mobile", 375]] as const) {
    const button = page.getByRole("button", { name: device, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => portfolio(page).locator("html").evaluate(() => window.innerWidth)).toBe(width);
  }
  const menu = portfolio(page).getByText("Menu", { exact: true });
  await menu.click();
  await expect(portfolio(page).getByRole("navigation", { name: "Portfolio sections" }).getByRole("link", { name: "Projects" })).toBeVisible();
  await menu.click();

  const [fullPreview] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: "Open full preview" }).click(),
  ]);
  await expect(fullPreview.getByRole("heading", { name: "Avery Rivera", exact: true })).toBeVisible();
  await fullPreview.close();

  const previewUrl = await page.locator("iframe").getAttribute("src");
  const html = await page.evaluate(async (url) => (await fetch(url)).text(), previewUrl!);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Download website" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("avery-rivera-portfolio.html");
  const output = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(output);
  expect(await readFile(output, "utf8")).toBe(html);
  await expect(portfolio(page).locator("script")).toHaveCount(0);

  await context.setOffline(true);
  const standalone = await context.newPage();
  await standalone.goto(pathToFileURL(output).href);
  await expect(standalone).toHaveTitle("Avery Rivera — Full Stack Engineer");
  await expect(standalone.getByRole("heading", { name: "Get in touch" })).toBeVisible();
  await expect(standalone.getByRole("link", { name: "avery@example.com" })).toHaveAttribute("href", "mailto:avery@example.com");
  expect(await standalone.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((face) => face.family.includes("Instrument Serif") && face.status === "loaded");
  })).toBe(true);
  await capture(standalone, "exported-portfolio", true);
  await standalone.close();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Generate another" }).click();
  await expect(page.getByRole("heading", { name: "Upload your resume" })).toBeVisible();
});

test("sample posts a real PDF using the same multipart route", async ({ page }) => {
  type UploadMonitor = Window & { uploadedResume?: File };
  // Observe the browser's file part before Chrome omits its bytes from DevTools request metadata.
  await page.addInitScript(() => {
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function (body) {
      const resume = body instanceof FormData ? body.get("resume") : null;
      if (resume instanceof File) (window as UploadMonitor).uploadedResume = resume;
      return send.call(this, body);
    };
  });
  await page.goto("/");
  const result = nextGeneration(page);
  await page.getByRole("button", { name: "Try a sample resume" }).click();
  const response = await result;
  const body = await response.json();
  expect(response.ok(), body.error?.message).toBe(true);
  expect(response.request().headers()["content-type"]).toContain("multipart/form-data");
  const file = await page.evaluate(async () => {
    const uploaded = (window as UploadMonitor).uploadedResume;
    return uploaded && { name: uploaded.name, bytes: [...new Uint8Array(await uploaded.arrayBuffer())] };
  });
  expect(file?.name).toBe("FolioForge-sample-resume.pdf");
  expect(Buffer.from(file?.bytes ?? [])).toEqual(await readFile(fixture("software-engineer")));
  expect(body.data.profile.projects[0].name).toBe("Transit Tracker");
  await expect(portfolio(page).getByRole("heading", { name: "Avery Rivera" })).toBeVisible();
});

test("sparse profiles omit absent sections, navigation and contact methods", async ({ page }) => {
  await page.goto("/");
  await upload(page, "minimal");
  await expect(portfolio(page).getByRole("heading", { name: "Morgan Bell" })).toBeVisible();
  await expect(portfolio(page).getByRole("heading", { name: "Education" })).toBeVisible();
  await expect(portfolio(page).getByRole("heading", { name: "Associate Degree in Design" })).toBeVisible();
  await expect(portfolio(page).getByText("Example Community College")).toBeVisible();
  await expect(portfolio(page).locator("#projects, #experience, #recognition, #contact, #about")).toHaveCount(0);
  await expect(portfolio(page).locator('nav a[href="#projects"], a[href^="mailto:"]')).toHaveCount(0);
});

test("renders genuine errors and allows removal and replacement", async ({ page }) => {
  await page.goto("/");
  const input = page.getByLabel("Resume PDF", { exact: true });
  await input.setInputFiles({ name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from("synthetic") });
  await expect(page.getByRole("alert")).toContainText("Choose a PDF resume");
  await expect(page.getByRole("button", { name: "Generate portfolio" })).toBeDisabled();

  await upload(page, "image-only");
  await expect(page.getByRole("alert")).toContainText("Export a text-selectable PDF or apply OCR");
  await expect(page.getByRole("button", { name: "Replace PDF" })).toBeEnabled();
  await page.getByRole("button", { name: "Remove selected PDF" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Choose PDF" })).toBeFocused();
  await upload(page, "design-two-column");
  await expect(portfolio(page).getByRole("heading", { name: "Jun Park" })).toBeVisible();
});

test("accepts a dropped PDF and announces the selected file", async ({ page }) => {
  await page.goto("/");
  const bytes = [...await readFile(fixture("minimal"))];
  const dataTransfer = await page.evaluateHandle((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(data)], "dropped-resume.pdf", { type: "application/pdf" }));
    return transfer;
  }, bytes);
  const zone = page.locator(".drop-zone");
  await zone.dispatchEvent("dragenter", { dataTransfer });
  await expect(zone).toContainText("Drop your PDF here");
  await zone.dispatchEvent("drop", { dataTransfer });
  await expect(zone).toContainText("dropped-resume.pdf");
  await expect(page.getByRole("button", { name: "Generate portfolio" })).toBeFocused();
  await page.getByRole("button", { name: "Generate portfolio" }).press("Enter");
  await expect(portfolio(page).getByRole("heading", { name: "Morgan Bell" })).toBeVisible();
  await dataTransfer.dispose();
});

test("cancelling an in-flight request keeps the selected file available", async ({ page }) => {
  await page.goto("/");
  const intercepted = page.waitForRequest("**/api/portfolio/generate");
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/portfolio/generate", async (route) => {
    await held;
    await route.abort().catch(() => {});
  }, { times: 1 });
  try {
    await upload(page, "minimal");
    await intercepted;
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".file-info")).toContainText("minimal.pdf");
    await expect(page.getByRole("button", { name: "Generate portfolio" })).toBeEnabled();
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
  await page.getByRole("button", { name: "Generate portfolio" }).click();
  await expect(portfolio(page).getByRole("heading", { name: "Morgan Bell" })).toBeVisible();
});

test("lands and previews cleanly at 375, 768, 1024 and 1440 pixels", async ({ page }, testInfo) => {
  for (const width of [375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Choose PDF" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (process.env.FOLIOFORGE_CAPTURE_SCREENSHOTS === "1") {
      await page.screenshot({ path: testInfo.outputPath("upload-" + width + ".png"), fullPage: true });
    }
    await upload(page, "software-engineer");
    await expect(portfolio(page).getByRole("heading", { name: "Avery Rivera" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await portfolio(page).locator("html").evaluate((root) => root.scrollWidth <= root.clientWidth)).toBe(true);
    await expect(page.getByRole("link", { name: "Download website" })).toBeVisible();
    if (width === 375) await capture(page, "mobile-preview", true);
  }
});
