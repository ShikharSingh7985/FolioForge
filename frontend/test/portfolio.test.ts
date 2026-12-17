import { createHash } from "node:crypto";
import { profileSchema, safeWebUrl } from "@folioforge/backend/profile";
import type { Profile } from "@folioforge/backend/profile";
import { describe, expect, it } from "vitest";
import { portfolioFilename, renderPortfolio } from "../src/portfolio/render";

const sparse: Profile = {
  name: "Nélia Verma",
  contact: { links: [] },
  education: [{ institution: "Example College", details: [] }],
  experience: [],
  internships: [],
  skills: { technical: [], general: [], professional: [] },
  projects: [],
  certifications: [],
  achievements: [],
  awards: [],
};

describe("standalone portfolio renderer", () => {
  it("omits missing sections and their navigation links", () => {
    const html = renderPortfolio(sparse);
    expect(html).toMatch(/^<!doctype html>/iu);
    expect(html).toContain("<title>Nélia Verma — Portfolio</title>");
    expect(html).toContain('href="#education"');
    expect(html).toContain("Example College");
    expect(html).not.toMatch(/(?:href="#|id=")(?:projects|experience|skills|contact|about|recognition)"/u);
  });

  it("escapes literal markup and allows only the bundled motion script", () => {
    const html = renderPortfolio({
      ...sparse,
      name: 'Nélia "N"',
      summary: '<script type="text/plain">Literal example</script> & <div>.',
    });
    expect(html).toContain("Nélia &quot;N&quot;");
    expect(html).toContain("&lt;script type=&quot;text/plain&quot;&gt;Literal example&lt;/script&gt; &amp; &lt;div&gt;.");
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gu)];
    expect(scripts).toHaveLength(1);
    expect(scripts[0][1]).not.toContain("Literal example");
    const digest = createHash("sha256").update(scripts[0][1]).digest("base64");
    expect(html).toContain("script-src &#x27;sha256-" + digest + "&#x27;");
  });

  it.each(["javascript:void(0)", "data:text/plain,example", "https://fixture-user@example.org/"])(
    "rejects disallowed destinations at both validation and rendering",
    (url) => {
      const profile = { ...sparse, contact: { links: [{ url, label: "Disallowed destination" }] } };
      expect(profileSchema.safeParse(profile).success).toBe(false);
      const html = renderPortfolio(profile);
      expect(html).not.toContain("Disallowed destination");
      expect(html).not.toContain(url);
    },
  );

  it("preserves a valid link's path and query through HTML escaping", () => {
    const url = "https://example.org/release.?source=cv&view=compact";
    const html = renderPortfolio({ ...sparse, contact: { links: [{ url, label: "Portfolio" }] } });
    expect(safeWebUrl(url)).toBe(url);
    expect(html).toContain('href="https://example.org/release.?source=cv&amp;view=compact"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it("builds a bounded, readable download name with a fallback", () => {
    expect(portfolioFilename("Nélia / Verma")).toBe("nélia-verma-portfolio.html");
    expect(portfolioFilename("../")).toBe("portfolio.html");
    expect(portfolioFilename("A".repeat(200))).toHaveLength(85);
  });
});
