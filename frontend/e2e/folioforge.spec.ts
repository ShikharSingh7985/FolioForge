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
  await Promise.all(page.frames().map((frame) => frame.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(document.getAnimations()
      .filter((animation) => animation.effect?.getTiming().iterations !== Infinity)
      .map((animation) => animation.finished));
  })));
  const folder = new URL("../../docs/screenshots/", import.meta.url);
  await mkdir(fileURLToPath(folder), { recursive: true });
  await page.screenshot({ path: fileURLToPath(new URL(name + ".png", folder)), fullPage, animations: "disabled" });
}

test("real PDF upload, three iframe sizes, full preview and offline download", async ({ page, context }, testInfo) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Upload your resume" })).toBeVisible();
  await capture(page, "upload");
  await page.getByLabel("Resume PDF", { exact: true }).setInputFiles(fixture("software-engineer"));
  await expect(page.getByText("software-engineer.pdf", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Generate portfolio" })).toBeEnabled();
  await capture(page, "selected-resume");
  const result = nextGeneration(page);
  await page.getByRole("button", { name: "Generate portfolio" }).click();
  expect((await (await result).json()).data.profile.name).toBe("Avery Rivera");
  await expect(page.getByRole("heading", { name: "Avery Rivera", exact: true })).toBeVisible();
  await expect(portfolio(page).getByRole("heading", { name: "Avery Rivera", exact: true })).toBeVisible();
  await expect(portfolio(page).getByRole("heading", { name: "Transit Tracker" })).toBeAttached();
  await expect(portfolio(page).getByRole("link", { name: /Repository/ }))
    .toHaveAttribute("href", "https://portfolio.example.com/transit-tracker/code");
  await expect(portfolio(page).getByRole("link", { name: "Live demo" }))
    .toHaveAttribute("href", "https://city-metrics.example.com/demo");
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
  await expect(portfolio(page).locator("html")).toHaveAttribute("data-portfolio-ready", "");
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
  await expect(page.getByRole("status", { name: "" }).filter({ hasText: "Download started" })).toBeAttached();
  const output = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(output);
  expect(await readFile(output, "utf8")).toBe(html);
  await expect(portfolio(page).locator("script#portfolio-motion")).toHaveCount(1);

  await context.setOffline(true);
  const standalone = await context.newPage();
  await standalone.goto(pathToFileURL(output).href);
  await expect(standalone).toHaveTitle("Avery Rivera — Full Stack Engineer");
  await expect(standalone.locator("html")).toHaveAttribute("data-motion-enabled", "");
  await expect(standalone.getByRole("heading", { name: "Get in touch" })).toBeVisible();
  await expect(standalone.getByRole("link", { name: "avery@example.com" })).toHaveAttribute("href", "mailto:avery@example.com");
  await expect(standalone.getByText("Presented the Transit Tracker prototype at a community data showcase.")).toBeVisible();
  expect(await standalone.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].some((face) => face.family.includes("Geist") && face.status === "loaded");
  })).toBe(true);
  await capture(standalone, "exported-portfolio", true);
  await standalone.setViewportSize({ width: 390, height: 844 });
  expect(await standalone.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture(standalone, "mobile-portfolio", true);
  await standalone.close();
  const noScript = await context.browser()!.newContext({ javaScriptEnabled: false, offline: true });
  try {
    const fallback = await noScript.newPage();
    await fallback.goto(pathToFileURL(output).href);
    await expect(fallback.getByRole("heading", { name: "Avery Rivera" })).toBeVisible();
    await expect(fallback.getByRole("heading", { name: "City Metrics" })).toBeVisible();
  } finally {
    await noScript.close();
  }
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

test("rejects an oversized PDF before sending it and accepts a subsequent valid file", async ({ page }) => {
  await page.goto("/");
  let submissions = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/portfolio/generate") && request.method() === "POST") submissions++;
  });
  await page.getByLabel("Resume PDF", { exact: true }).setInputFiles({
    name: "oversized.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole("alert")).toContainText("exceeds 5 MB");
  await expect(page.getByRole("button", { name: "Generate portfolio" })).toBeDisabled();
  expect(submissions).toBe(0);
  await upload(page, "minimal");
  await expect(portfolio(page).getByRole("heading", { name: "Morgan Bell" })).toBeVisible();
  expect(submissions).toBe(1);
});

test("reports a lost network connection and retries the selected PDF after reconnection", async ({ page, context }) => {
  await page.goto("/");
  await context.setOffline(true);
  try {
    await upload(page, "minimal");
    await expect(page.getByRole("alert")).toContainText("Could not reach the conversion service");
    await expect(page.getByRole("button", { name: "Generate portfolio" })).toBeEnabled();
    await expect(page.locator(".file-info")).toContainText("minimal.pdf");
  } finally {
    await context.setOffline(false);
  }
  const result = nextGeneration(page);
  await page.getByRole("button", { name: "Generate portfolio" }).click();
  expect((await (await result).json()).data.profile.name).toBe("Morgan Bell");
  await expect(portfolio(page).getByRole("heading", { name: "Morgan Bell" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("renders literal markup as text and keeps only safe annotation destinations", async ({ page }) => {
  await page.goto("/");
  await upload(page, "display-safety");
  const frame = portfolio(page);
  await expect(frame.getByRole("heading", { name: "Casey Example" })).toBeVisible();
  await expect(frame.getByText("Documented the literal tokens <div> and <sample-marker> and the comparison a < b & b > c.")).toBeVisible();
  await expect(frame.locator('sample-marker, script:not(#portfolio-motion), a[href^="javascript:"], a[href^="data:"]')).toHaveCount(0);
  await expect(frame.locator('.hero-actions a[href="https://portfolio.example.org/release."]')).toHaveCount(1);
  await expect(frame.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", /script-src 'sha256-[\w+/]+='/u);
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
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(900);
    expect(await portfolio(page).locator("html").evaluate((root) => root.scrollWidth <= root.clientWidth)).toBe(true);
    await expect(page.getByRole("link", { name: "Download website" })).toBeVisible();
    if (process.env.FOLIOFORGE_CAPTURE_SCREENSHOTS === "1" && width === 375) {
      await page.screenshot({ path: testInfo.outputPath("workspace-mobile.png"), animations: "disabled" });
    }
  }
});

test("tracks cursor and scroll on desktop and respects touch and reduced motion", async ({ page, browser }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 720 });
  await page.goto("/");
  await expect(page.locator(".headline-word")).toHaveCount(6);
  await expect.poll(() => page.locator(".pipeline-source").evaluate((source) => getComputedStyle(source).animationName)).toBe("source-float");
  const zone = page.locator(".drop-zone");
  await zone.hover({ position: { x: 58, y: 51 } });
  await expect(zone).toHaveAttribute("data-tracking", "");
  await expect(zone.locator(".drop-rail rect")).toHaveCSS("animation-name", "rail-dash");
  await expect(page.locator(".ambient-spotlight")).toHaveCSS("opacity", "1");
  await page.getByRole("link", { name: "How it works" }).click();
  await expect(page.locator(".how-it-works")).toHaveClass(/has-entered/u);
  await expect.poll(() => page.locator(".landing-progress").evaluate((bar) => bar.style.transform)).not.toBe("scaleX(0)");

  await upload(page, "software-engineer");
  const frame = portfolio(page);
  const project = frame.locator(".project").first();
  await project.hover();
  await expect(project).toHaveAttribute("data-tracking", "");
  await expect(project).toHaveClass(/motion-enter/u);
  if (process.env.FOLIOFORGE_CAPTURE_SCREENSHOTS === "1") {
    await page.screenshot({ path: testInfo.outputPath("workspace-hover.png") });
  }
  const experience = frame.getByRole("link", { name: "Experience" });
  await experience.click();
  await expect(experience).toHaveAttribute("aria-current", "location");
  await expect.poll(() => frame.locator(".timeline").first().evaluate((timeline) =>
    Number((timeline as HTMLElement).style.getPropertyValue("--timeline-progress")))).toBeGreaterThan(0);
  await expect.poll(() => frame.locator(".portfolio-progress").evaluate((bar) =>
    (bar as HTMLElement).style.transform)).not.toBe("scaleX(0)");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 820 });
  await page.getByRole("button", { name: "Mobile", exact: true }).press("Enter");
  await expect(frame.locator("html")).not.toHaveAttribute("data-motion-enabled", "");
  await expect(frame.locator(".identity-tile")).toHaveCSS("animation-name", "none");
  await expect(frame.getByRole("heading", { name: "Avery Rivera" })).toBeVisible();
  await expect(page.locator(".browser-frame")).toHaveCSS("transition-duration", "0s");
  await page.getByRole("button", { name: "Generate another" }).click();
  await expect(page.locator(".pipeline-source")).toHaveCSS("animation-name", "none");
  await expect(page.getByRole("button", { name: "Choose PDF" })).toBeVisible();

  const touch = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 820 } });
  try {
    const mobile = await touch.newPage();
    await mobile.goto(page.url());
    expect(await mobile.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    await expect(mobile.locator(".ambient-spotlight")).toBeHidden();
    await mobile.getByRole("button", { name: "Try a sample resume" }).tap();
    await expect(portfolio(mobile).getByRole("heading", { name: "Avery Rivera" })).toBeVisible();
    await expect(mobile.getByRole("button", { name: "Mobile", exact: true })).toHaveAttribute("aria-pressed", "true");
  } finally {
    await touch.close();
  }
});

test("lays out long content and clears it before generating another candidate", async ({ page, context }) => {
  await page.goto("/");
  await upload(page, "long-profile");
  const fullName = "Alexandria-Marguerite von Alderwood-Sutherland de la Valmont";
  await expect(page.getByRole("heading", { name: fullName })).toBeVisible();
  const frame = portfolio(page);
  await expect(frame.getByRole("heading", { name: fullName })).toBeVisible();
  await expect(frame.locator("#skills .pills li")).toHaveCount(17);
  await expect(frame.locator(".timeline-entry")).toHaveCount(2);
  await expect(frame.getByText(/Built a dashboard for teams/)).toBeVisible();
  await frame.getByText("Read project details", { exact: true }).click();
  await expect(frame.getByText(/integration checks for the data processing pipeline/)).toBeVisible();
  const previousUrl = await page.locator("iframe").getAttribute("src");
  const [fullPreview] = await Promise.all([
    context.waitForEvent("page"),
    page.getByRole("link", { name: "Open full preview" }).click(),
  ]);
  await expect(fullPreview.getByRole("heading", { name: fullName })).toBeVisible();

  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 960 });
    await fullPreview.setViewportSize({ width, height: 960 });
    expect(await fullPreview.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const title = await fullPreview.locator("h1").boundingBox();
    const button = await page.getByRole("link", { name: "Download website" }).boundingBox();
    expect((title?.x ?? width) + (title?.width ?? 1)).toBeLessThanOrEqual(width);
    expect((button?.x ?? width) + (button?.width ?? 1)).toBeLessThanOrEqual(width);
    if (width === 1440) expect(title?.height).toBeLessThan(335);
    if (width === 375) expect(title?.height).toBeLessThan(225);
  }
  await fullPreview.setViewportSize({ width: 375, height: 900 });
  await fullPreview.getByText("Menu", { exact: true }).click();
  await fullPreview.getByRole("navigation", { name: "Portfolio sections" }).getByRole("link", { name: "Projects" }).click();
  expect(new URL(fullPreview.url()).hash).toBe("#projects");
  await fullPreview.close();

  await page.getByRole("button", { name: "Generate another" }).click();
  await expect(page.locator("iframe")).toHaveCount(0);
  await upload(page, "minimal");
  await expect(portfolio(page).getByRole("heading", { name: "Morgan Bell" })).toBeVisible();
  await expect(portfolio(page).getByText(/Alexandria-Marguerite/)).toHaveCount(0);
  await expect(page.locator("iframe")).not.toHaveAttribute("src", previousUrl!);
});
