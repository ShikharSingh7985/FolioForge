import { readFileSync } from "node:fs";
import { once } from "node:events";
import { createServer, request as httpRequest } from "node:http";
import type { ClientRequest } from "node:http";
import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.ts";
import { readConfig } from "../src/config.ts";
import { profileSchema } from "../src/validators/profile.ts";

const config = readConfig({});
const app = createApp(config);
const endpoint = "/api/portfolio/generate";
const fixture = (name: string) => readFileSync(new URL("./fixtures/" + name + ".pdf", import.meta.url));

function upload(name: string, api = app) {
  return request(api).post(endpoint).attach("resume", fixture(name), {
    filename: name + ".pdf",
    contentType: "application/pdf",
  });
}

async function streamMultipart(api: typeof app, send: (outgoing: ClientRequest) => void) {
  const server = createServer(api).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const { port } = server.address() as { port: number };
    return await new Promise<{ status?: number; code: string }>((resolve, reject) => {
      const outgoing = httpRequest({ hostname: "127.0.0.1", port, path: endpoint, method: "POST",
        headers: { "Content-Type": "multipart/form-data; boundary=folioforge", "Transfer-Encoding": "chunked" } },
      (incoming) => {
        incoming.setEncoding("utf8");
        let payload = "";
        incoming.on("data", (chunk: string) => { payload += chunk; });
        incoming.on("error", reject);
        incoming.on("end", () => {
          outgoing.destroy();
          try {
            resolve({ status: incoming.statusCode, code: JSON.parse(payload).error.code });
          } catch (error) {
            reject(error);
          }
        });
      });
      outgoing.on("error", reject);
      outgoing.setTimeout(2000, () => outgoing.destroy(new Error("Upload limit response did not arrive.")));
      send(outgoing);
    });
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

describe("FolioForge API", () => {
  it("reports health and prevents caching", async () => {
    const response = await request(app).get("/api/health").expect(200).expect("Cache-Control", "no-store");
    expect(response.body).toEqual({ success: true, data: { status: "ok" } });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });

  it("permits configured browser origins and rejects other origins", async () => {
    await request(app).options(endpoint)
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST")
      .expect(204).expect("Access-Control-Allow-Origin", "http://localhost:5173");
    const response = await request(app).get("/api/health").set("Origin", "https://unlisted.example").expect(403);
    expect(response.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    expect(() => readConfig({ CORS_ORIGINS: "*" })).toThrow("exact HTTP(S) origins");
    expect(() => readConfig({ CORS_ORIGINS: "https://*.example.org" })).toThrow("exact HTTP(S) origins");
    const otherPort = await upload("minimal").set("Origin", "http://localhost:5174").expect(403);
    expect(otherPort.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  it("returns consistent JSON on unknown routes", async () => {
    const response = await request(app).get("/api/unknown").expect(404);
    expect(response.body).toMatchObject({ success: false, error: { code: "NOT_FOUND" } });
  });

  it("extracts a software engineer's profile, dated roles, skills and safe links", async () => {
    const { body } = await upload("software-engineer").expect(200);
    expect(body.success).toBe(true);
    expect(body.data.warnings).toEqual([]);
    const profile = profileSchema.parse(body.data.profile);
    expect(profile).toMatchObject({
      name: "Avery Rivera",
      headline: "Full Stack Engineer",
      summary: "Builds web applications for teams handling public data. Writes documentation and coaches junior developers.",
      contact: {
        email: "avery@example.com",
        phone: "+1 (202) 555-0147",
        location: "Boston, MA",
        links: [
          { url: "https://portfolio.example.com/", label: "Portfolio" },
          { url: "https://portfolio.example.com/writing", label: "Documentation" },
        ],
      },
      education: [{
        institution: "Example State University",
        qualification: "B.S. Computer Science",
        dates: { start: "2018", end: "2022" },
      }],
      experience: [{
        title: "Full Stack Engineer",
        company: "Example Civic Labs",
        dates: { start: "Jan 2023", end: "Present" },
        details: ["Built an internal reporting tool.", "Maintained React and Node.js services."],
      }],
      internships: [{
        title: "Software Engineering Intern",
        company: "Example Kite Studio",
        dates: { start: "Jun 2022", end: "Aug 2022" },
      }],
      skills: {
        technical: ["TypeScript", "Python", "React", "Node.js", "PostgreSQL"],
        professional: ["Mentoring", "Written communication"],
        general: [],
      },
      projects: [
        {
          name: "Transit Tracker",
          descriptions: ["Built a map for public transit arrival data."],
          technologies: ["React", "TypeScript", "PostgreSQL"],
          links: [{ url: "https://portfolio.example.com/transit-tracker/code", label: "Repository" }],
        },
        {
          name: "City Metrics",
          descriptions: ["Visualized monthly service reports."],
          links: [{ url: "https://city-metrics.example.com/demo" }],
        },
      ],
      certifications: ["Cloud Fundamentals Certificate - Example Academy"],
      achievements: ["Presented the Transit Tracker prototype at a community data showcase."],
      awards: ["Community Data Prize, 2022"],
    });
    expect(JSON.stringify(profile)).not.toContain("javascript:");
  });

  it("handles multiple pages, alternative headings, date formats and numbered bullets", async () => {
    const { body } = await upload("research-analyst-multipage").expect(200);
    const profile = profileSchema.parse(body.data.profile);
    expect(profile.contact).toEqual({ location: "Toronto, Ontario", links: [] });
    expect(profile.experience).toMatchObject([
      { title: "Research Analyst", dates: { start: "09/2021", end: "2023-12" },
        details: ["Analyzed survey responses from community programs.", "Wrote a quarterly report."] },
      { title: "Thesis Research Assistant", company: "Maple Centre", dates: { start: "September 2019", end: "May 2021" },
        details: ["Cleaned and documented survey datasets for a multi-year study."] },
    ]);
    expect(profile.education).toMatchObject([{ qualification: "Master of Public Policy", dates: { start: "2019", end: "2021" } }]);
    expect(profile.skills).toEqual({ technical: ["R", "SQL"], professional: ["Facilitation"], general: ["NVivo"] });
    expect(profile.projects).toMatchObject([{ name: "Community Survey Atlas", technologies: ["R", "QGIS"],
      links: [{ url: "https://atlas.example.org/" }] }]);
    expect(profile.achievements).toEqual(["Presented findings at an interdisciplinary research forum."]);
    expect(JSON.stringify(profile)).not.toContain("Example Policy Research Brief");
  });

  it("keeps two-column contact, skills and experience separate", async () => {
    const { body } = await upload("design-two-column").expect(200);
    const profile = profileSchema.parse(body.data.profile);
    expect(profile).toMatchObject({
      name: "Jun Park",
      headline: "Product Designer",
      contact: { email: "jun@example.org", location: "Seoul, South Korea", links: [{ url: "https://design.example.org/" }] },
      skills: { technical: ["Figma", "Illustrator"], professional: ["Facilitation", "Collaboration"] },
      experience: [{ title: "Product Designer", company: "Example Design Studio",
        details: ["Designed prototypes for a library service."] }],
      education: [{ qualification: "Bachelor of Design", institution: "Example Arts University" }],
      projects: [{ name: "Inclusive Catalog", links: [{ url: "https://design.example.org/catalog" }] }],
    });
  });

  it("omits absent fields and returns empty arrays for absent sections", async () => {
    const { body } = await upload("minimal").expect(200);
    const profile = profileSchema.parse(body.data.profile);
    expect(profile).toEqual({
      name: "Morgan Bell",
      contact: { links: [] },
      education: [{ qualification: "Associate Degree in Design", institution: "Example Community College", details: [] }],
      experience: [], internships: [], projects: [], certifications: [], achievements: [], awards: [],
      skills: { technical: [], professional: [], general: [] },
    });
  });

  it("warns when a name cannot be inferred without inventing one", async () => {
    const { body } = await upload("no-name").expect(200);
    expect(body.data.profile.name).toBeUndefined();
    expect(body.data.warnings).toMatchObject([{ code: "NAME_NOT_IDENTIFIED" }]);
  });

  it("preserves ambiguous items under their combined source heading", async () => {
    const { body } = await upload("combined-recognition").expect(200);
    expect(profileSchema.parse(body.data.profile)).toMatchObject({
      certifications: ["Example Cloud Certificate"],
      awards: ["Design Prize"],
      achievements: [],
      recognition: [{ title: "Certifications and Awards", items: ["Community Fellowship"] }],
    });
  });

  it("warns about skipped scan pages while preserving readable pages", async () => {
    const { body } = await upload("mixed-text-and-scan").expect(200);
    expect(body.data.warnings).toContainEqual({
      code: "PAGES_WITHOUT_TEXT", pages: [1], message: "Some pages had no readable text and were skipped.",
    });
    expect(body.data.profile.skills.technical).toEqual(["HTML", "CSS"]);
    expect(body.data.profile.name).toBe("Morgan Bell");
  });
});

describe("audit resume corpus", () => {
  it("separates a student's numbered projects, education and deduplicated skills", async () => {
    const { body } = await upload("student-projects").expect(200);
    expect(profileSchema.parse(body.data.profile)).toEqual({
      name: "Mira Rao", headline: "Software Engineering Student",
      contact: { email: "mira@example.org", phone: "+91 90000 12345", location: "Pune, India",
        github: "https://github.com/mira-fixture", links: [] },
      education: [{ institution: "Example Lakeside University", qualification: "Bachelor of Computer Science",
        dates: { start: "2022", end: "2026" }, details: [] }],
      experience: [], internships: [],
      skills: { technical: ["Python", "React", "SQLite"], professional: [], general: [] },
      projects: [
        { name: "Campus Route Planner", descriptions: ["Mapped step-free paths for a campus accessibility project."],
          technologies: ["Python", "Leaflet"], links: [] },
        { name: "Study Room Scheduler", descriptions: ["Built a booking interface for reserving library rooms."],
          technologies: ["React", "SQLite"],
          links: [{ url: "https://github.com/mira-fixture/scheduler", label: "Repository" }] },
      ],
      achievements: [], awards: [], certifications: [],
    });
  });

  it("preserves a Unicode identity, non-technical practice, certification and achievement", async () => {
    const { body } = await upload("clinical-operations").expect(200);
    expect(profileSchema.parse(body.data.profile)).toEqual({
      name: "Élodie D’Arcy-León", headline: "Occupational Therapist",
      summary: "Supports rehabilitation and coordinates care planning in community clinics.",
      contact: { email: "elodie@example.org", phone: "+1-514-555-0137 x42", location: "Montréal, Québec",
        linkedin: "https://www.linkedin.com/in/elodie-fixture", links: [] },
      education: [{ institution: "North Shore University", qualification: "Master of Occupational Therapy",
        dates: { start: "2016", end: "2018" }, details: [] }],
      experience: [{ title: "Occupational Therapist", company: "North Quay Rehabilitation",
        dates: { start: "Feb 2019", end: "Present" },
        details: ["Coordinated discharge planning with community clinics during follow-up.",
          "Reviewed care plans with clients and families."] }],
      internships: [], projects: [], awards: [],
      skills: { technical: [], general: [], professional: ["Care planning", "Interdisciplinary collaboration", "Client education"] },
      certifications: ["Occupational Therapy Practice Certificate"],
      achievements: ["Developed a checklist for follow-up appointments."],
    });
  });

  it("keeps a compact contact sidebar out of same-row work entries", async () => {
    const { body } = await upload("compact-sidebar").expect(200);
    expect(profileSchema.parse(body.data.profile)).toMatchObject({
      name: "Devon Kim", headline: "Bookkeeper",
      contact: { email: "devon@example.org", links: [] },
      experience: [{ title: "Bookkeeper", company: "Bright Field",
        dates: { start: "2020", end: "Present" }, details: ["Processed monthly accounts payable reports."] }],
    });
  });

  it("associates dates across a page break and keeps a long wrapped project description together", async () => {
    const { body } = await upload("long-profile").expect(200);
    const profile = profileSchema.parse(body.data.profile);
    expect(profile.name).toBe("Alexandria-Marguerite von Alderwood-Sutherland de la Valmont");
    expect(profile.experience).toEqual([
      { title: "Cloud Systems Engineer", company: "Blue Harbor", dates: { start: "Mar 2021", end: "Present" },
        details: ["Maintained service dashboards and release checks.",
          "Documented maintenance windows and runbooks for platform operators.",
          "Prepared operational summaries for recurring infrastructure reviews.",
          "Wrote guidance for monitoring internal services and responding to alerts.",
          "Coordinated handoffs between engineering and support teams."] },
      { title: "Staff Software Engineer", company: "Cedar Atlas", dates: { start: "Aug 2018", end: "Feb 2021" },
        details: ["Reviewed release automation and documented the deployment process."] },
    ]);
    expect(profile.projects).toHaveLength(2);
    expect(profile.projects[0]).toMatchObject({
      name: "Scheduling Observatory",
      technologies: ["TypeScript", "PostgreSQL", "Grafana"],
      descriptions: ["Built a dashboard for teams to inspect delayed background jobs, understand which dependencies were involved, " +
        "and review supporting logs before rerunning individual tasks. The dashboard groups events by source and time, " +
        "keeps related status updates together, and includes an accessible summary for each job. Wrote setup guidance, " +
        "documented the status definitions, and added integration checks for the data processing pipeline."],
    });
    expect(profile.skills.technical).toEqual(["TypeScript", "JavaScript", "Python", "Go", "PostgreSQL", "Redis", "Kafka", "Docker",
      "Kubernetes", "Terraform", "Linux", "Grafana", "Prometheus", "Git", "GitHub Actions", "OpenTelemetry", "REST APIs"]);
  });

  it("preserves printable text through JSON escaping and omits unsupported annotation schemes", async () => {
    const response = await upload("display-safety").expect(200).expect("Cache-Control", "no-store");
    const profile = profileSchema.parse(response.body.data.profile);
    expect(response.text).toContain("\\u003cdiv\\u003e");
    expect(profile.summary).toBe("Documented the literal tokens <div> and <sample-marker> and the comparison a < b & b > c.");
    expect(profile.contact.links).toEqual([{ url: "https://portfolio.example.org/release.", label: "Portfolio" }]);
    expect(response.text).not.toMatch(/javascript:|data:text/u);
  });
});

describe("upload and processing errors", () => {
  it("requires multipart form data", async () => {
    const { body } = await request(app).post(endpoint).send({ sample: true }).expect(415);
    expect(body.error.code).toBe("MULTIPART_REQUIRED");
  });

  it("requires a resume part in a multipart request", async () => {
    const boundary = "folioforge-empty";
    const { body } = await request(app).post(endpoint)
      .set("Content-Type", "multipart/form-data; boundary=" + boundary)
      .send("--" + boundary + "--\r\n").expect(400);
    expect(body.error.code).toBe("FILE_REQUIRED");
  });

  it("rejects an unexpected file field", async () => {
    const { body } = await request(app).post(endpoint).attach("file", fixture("minimal"), "wrong.pdf").expect(400);
    expect(body.error.code).toBe("UNEXPECTED_UPLOAD_FIELD");
  });

  it("rejects malformed multipart bodies", async () => {
    const { body } = await request(app).post(endpoint)
      .set("Content-Type", "multipart/form-data; boundary=folioforge")
      .send("--folioforge").expect(400);
    expect(body.error.code).toBe("MALFORMED_MULTIPART");
  });

  it.each([
    ["valid.txt", "application/pdf"],
    ["valid.pdf", "text/plain"],
  ])("rejects mismatched upload metadata (%s, %s)", async (filename, contentType) => {
    const { body } = await request(app).post(endpoint).attach("resume", fixture("minimal"), { filename, contentType }).expect(415);
    expect(body.error.code).toBe("PDF_REQUIRED");
  });

  it("rejects invalid signatures even when the extension and mime type are PDF", async () => {
    const { body } = await request(app).post(endpoint).attach("resume", Buffer.from("not a pdf"), "fake.pdf").expect(415);
    expect(body.error.code).toBe("INVALID_PDF_SIGNATURE");
  });

  it("rejects a zero-byte upload", async () => {
    const { body } = await request(app).post(endpoint).attach("resume", Buffer.alloc(0), "empty.pdf").expect(400);
    expect(body.error.code).toBe("EMPTY_UPLOAD");
  });

  it("rejects malformed PDFs including invalid cross-reference data", async () => {
    const file = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\nstartxref\n10\n%%EOF\n");
    const { body } = await request(app).post(endpoint).attach("resume", file, "malformed.pdf").expect(422);
    expect(body.error.code).toBe("INVALID_PDF");
  });

  it("rejects a truncated PDF", async () => {
    const file = fixture("minimal").subarray(0, -30);
    const { body } = await request(app).post(endpoint).attach("resume", file, "partial.pdf").expect(422);
    expect(body.error.code).toBe("INVALID_PDF");
  });

  it.each([
    ["blank", "EMPTY_PDF"],
    ["image-only", "NO_EXTRACTABLE_TEXT"],
    ["password-protected", "ENCRYPTED_PDF"],
    ["permissions-restricted", "ENCRYPTED_PDF"],
  ])("reports why %s cannot be processed", async (name, code) => {
    const { body } = await upload(name).expect(422);
    expect(body.error).toMatchObject({ code, message: expect.any(String) });
  });

  it("gives actionable guidance for a scan above the raster inspection limit", async () => {
    const { body } = await upload("high-resolution-scan").expect(422);
    expect(body.error.message).toContain("selectable text");
    expect(body.error.message).toContain("OCR");
  });

  it("rejects file parts larger than the configured maximum", async () => {
    const api = createApp({ ...config, maxUploadBytes: 1000 });
    const { body } = await upload("minimal", api).expect(413);
    expect(body.error.code).toBe("UPLOAD_TOO_LARGE");
  });

  it("bounds multipart overhead when the client streams a chunked body", async () => {
    const api = createApp({ ...config, maxUploadBytes: 1000 });
    const response = await streamMultipart(api, (outgoing) => outgoing.end(Buffer.alloc(70 * 1024, 32)));
    expect(response).toEqual({ status: 413, code: "UPLOAD_TOO_LARGE" });
  });

  it("times out a stalled upload and releases its admission slot", async () => {
    const api = createApp({ ...config, maxConcurrentUploads: 1, uploadTimeoutMs: 250 });
    const response = await streamMultipart(api, (outgoing) => outgoing.write("--folioforge\r\n"));
    expect(response).toEqual({ status: 408, code: "UPLOAD_TIMEOUT" });
    await upload("minimal", api).expect(200);
  });

  it("limits concurrent uploads and admits a later candidate after work finishes", async () => {
    const limited = createApp({ ...config, maxConcurrentUploads: 1 });
    const responses = await Promise.all([upload("minimal", limited), upload("software-engineer", limited)]);
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 503]);
    const busy = responses.find(({ status }) => status === 503);
    expect(busy?.body.error.code).toBe("UPLOAD_BUSY");
    expect(busy?.headers["retry-after"]).toBe("1");
    const retry = await upload("clinical-operations", limited).expect(200);
    expect(retry.body.data.profile.contact.email).toBe("elodie@example.org");
  });

  it("enforces the PDF page cap", async () => {
    const { body } = await upload("research-analyst-multipage", createApp({ ...config, maxPages: 1 })).expect(422);
    expect(body.error.code).toBe("PAGE_LIMIT_EXCEEDED");
  });

  it("enforces the extracted text budget", async () => {
    const { body } = await upload("software-engineer", createApp({ ...config, maxTextChars: 100 })).expect(422);
    expect(body.error.code).toBe("TEXT_LIMIT_EXCEEDED");
  });

  it("times out processing and accepts the next request after cleanup", async () => {
    const limited = createApp({ ...config, processingTimeoutMs: 1, maxConcurrentUploads: 1 });
    const { body } = await upload("minimal", limited).expect(422);
    expect(body.error.code).toBe("PROCESSING_TIMEOUT");
    await upload("minimal", limited).expect(422);
    await request(limited).get("/api/health").expect(200);
  });
});
