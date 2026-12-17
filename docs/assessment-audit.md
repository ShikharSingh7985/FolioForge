# Work2Hire assessment audit

## Rubric and evidence

| Official criterion | Weight | Evidence in FolioForge |
| --- | --- | --- |
| End-to-end functionality | 30% | A selected or dropped PDF goes through the real multipart API and generates a portfolio without additional candidate input. The sample follows the same path. The browser suite opens and downloads the generated HTML, opens the download offline, and checks that generating another portfolio clears the previous profile. |
| UI/UX and portfolio design | 25% | The upload flow shows selected files, validation feedback, progress, and retry. The portfolio omits absent sections and their navigation links. The browser suite checks real iframe widths and page layouts from 320 to 1440 px, including a long name and dense resume. |
| Backend and API integration | 20% | PDF.js extracts position-aware text and link annotations. Section rules build a profile validated with Zod on both sides of the API. Multipart tests cover file type, malformed and encrypted PDFs, image-only files, resource limits, and structured errors. |
| Code quality and project structure | 15% | Upload middleware, extraction, parsing, schema validation, API client, and static rendering have separate responsibilities. One HTML renderer supplies the inline preview, full preview, and export. ESLint, TypeScript, and the API, frontend, and browser suites verify the implementation. |
| Documentation and ease of execution | 10% | The [README](../README.md) includes installation, one-command development, production preview, environment and API configuration, and synthetic screenshots. The test PDFs are checked in. |

These are verification notes against the published criteria. Work2Hire assigns the assessment score.

## Parsing evidence

Each row uses a real synthetic PDF and asserts specific expected values in the [multipart API suite](../backend/test/portfolio-api.test.ts).

| Resume | Fields asserted |
| --- | --- |
| `student-projects.pdf` | Student headline and contact, degree and institution, two numbered projects, project technologies and link, deduplicated skills, and missing work history |
| `software-engineer.pdf` | Experienced developer's identity, summary, professional links, dated role and internship, education, skills, projects, certification, achievement, and award |
| `minimal.pdf` | Fresher's education and omitted work, projects, certifications, and contact |
| `clinical-operations.pdf` | Non-technical role, accented name and city, phone extension, employer, wrapped responsibilities, qualifications, licensure, and accomplishment |
| `research-analyst-multipage.pdf` | Multipage research resume with numbered details, original date formats, alternative headings, and project continuity |
| `long-profile.pdf` | Repeated heading across pages, two correctly grouped roles, long wrapped project description, and 17 distinct technical skills |
| `design-two-column.pdf` and `compact-sidebar.pdf` | Skills, contact, experience, education, and projects stay in their respective columns, including a sidebar with two rows |
| `no-name.pdf` | An unrecognized name is omitted with a warning |
| `combined-recognition.pdf` | Certifications and awards are extracted while ambiguous recognition keeps its original heading |

The new cases exposed missing numbered projects, mixed sidebar and experience fields, role titles misclassified as employers, lost phone extensions, split descriptions, and certification text falling into skills. The parser now handles those cases with section, layout, typography, and field rules. Summaries and professional details remain grounded in the resume text. These assertions support the listed outcomes and do not estimate general parsing accuracy.

## Input handling and export safety

- The route checks multipart structure, extensions, MIME types, PDF headers, and the end marker. It uses memory storage, bounds the incoming request, and limits simultaneous uploads. Tests exercise invalid metadata and signatures, oversized uploads, a stalled connection, and a later request after admission or processing limits are reached.
- PDF work is isolated from the HTTP request loop in a worker with time and V8 heap limits. PDF.js extraction defaults to 12 pages and 80,000 characters, with a cap on text runs and annotations. The graphics check for textless documents also caps raster dimensions by pixel count. A rejected scan receives guidance on exporting selectable text or applying OCR.
- React escapes resume text in the standalone HTML. The renderer and profile schema share an HTTP(S) destination validator. Unit and browser tests check literal tag rendering and rejection of unsafe annotation schemes. The iframe has an opaque origin. Both the preview and download use a Content Security Policy that permits only the bundled animation script by its SHA-256 hash. [OWASP XSS prevention guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- CORS uses exact origins, with wildcard configuration rejected. API responses use `Cache-Control: no-store`. The app does not write uploaded PDFs to disk or print extracted resume text. The repository contains synthetic PDFs and example environment files.

## Verification results

- `npm ci --offline --cache .npm-cache`, `npm run lint`, `npm run typecheck`, and both production builds through `npm run build` passed.
- `npm test` passed 37 API tests. `npm run test:frontend` passed 10 frontend unit tests. `npm run test:browser` passed 11 real Chrome journeys.
- `npm audit` reported zero vulnerabilities. A tracked-file check found no actual environment files or matches for the credential patterns checked.
- Browser checks covered 320, 375, 768, 1024, and 1440 px. Review of the long profile prompted smaller headings for long names, more navigation padding, and aligned project card footers. The [submission screenshots](../README.md#screenshots) use the bundled demonstration resume.

## Measured API timing

At audit commit `1387e9e`, the compiled API was exercised with five sequential multipart requests per fixture after one warm-up upload. These measurements predate the demonstration PDF refresh. They include local HTTP handling, worker startup, extraction, parsing, and response validation on Windows with Node 22.19.0.

| Synthetic PDF | Median | Observed range |
| --- | ---: | ---: |
| `software-engineer.pdf` | 559 ms | 429–1,278 ms |
| `clinical-operations.pdf` | 1,215 ms | 948–1,406 ms |
| `long-profile.pdf` | 1,169 ms | 841–2,614 ms |

## Limits

Scans need OCR or a text-selectable export. The parser handles known section aliases and common layouts. Unfamiliar headings, unusual reading order, and ambiguous text can still produce partial profiles. Browser verification used Chrome. The assessment requires a repository link accessible to Work2Hire. The verified implementation and screenshots are prepared locally.
