# FolioForge

FolioForge turns a text-based PDF resume into a responsive portfolio website. Upload the PDF, preview the extracted profile as a site, and download a single HTML file that opens offline.

## Problem and solution

Publishing a portfolio often means re-entering information already in a resume. FolioForge extracts that information locally, organizes it into a structured profile, and renders a website without asking the candidate to fill in any fields.

- Upload a PDF by choosing a file or dragging it onto the page.
- Extract a name, headline, summary, contact details, education, experience, internships, skills, projects, certifications, achievements, and awards where present.
- Check the site in desktop, tablet, and mobile viewports from a single preview toolbar. Missing fields and empty sections are omitted.
- Download the same HTML used by the preview, including its styling and display font.
- Try the bundled [synthetic resume](backend/test/fixtures/software-engineer.pdf) to exercise the complete pipeline. Its names, contact details, and professional links are demonstration data.

## Quick start

Use Node.js 22.19 or later in the 22.x line, Node.js 24.x, or Node.js 26 and later. Use npm 10 or later. From the repository root, run:

```sh
npm ci
npm run dev
```

Open [FolioForge](http://127.0.0.1:5173) while the development servers are running. The API listens on port 3001. The default setup works without environment files, API credentials, or a database.

Select **Try a sample resume**, or download the linked PDF, choose it, and select **Generate portfolio**. Use the preview controls to change its viewport and **Download website** to save the standalone file.

To preview a production build locally, stop the development command, then run:

```sh
npm run build
npm start
```

## Workflow and architecture

```mermaid
flowchart LR
    subgraph Client["Browser"]
        PDF["Choose a PDF"] --> Upload["Validate and upload"]
        Profile["Validate the profile"] --> HTML["Render one HTML document"]
        HTML --> Preview["Sandboxed preview"]
        HTML --> Download["Standalone HTML download"]
    end
    subgraph Server["Node.js API"]
        Route["Express and Multer"] --> Worker["Bounded PDF.js worker"]
        Worker --> Parser["Extract text and parse sections"]
        Parser --> Schema["Validate with Zod"]
    end
    Upload -->|Multipart request| Route
    Schema -->|Profile and warnings| Profile
```

PDF.js extracts text positions and link annotations from each page. The parser groups text into rows and columns, recognizes section headings, and extracts profile fields using contextual rules. A Zod schema validates the result before the API returns it.

The browser validates the profile against the same schema and renders a complete document from React components. The preview and download share the same HTML, embedded CSS, Geist font, and small vanilla JavaScript animation script. Preview controls change the iframe's actual viewport width. The portfolio uses abstract identity marks and project artwork derived from the extracted profile. The landing page and portfolio follow the browser's reduced-motion preference.

## Stack and structure

| Layer | Tools |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Motion for React |
| API and PDF processing | Node.js, Express, Multer, PDF.js, Zod |
| Verification | ESLint, TypeScript, Vitest, Supertest, Playwright |
| Package management | npm workspaces with one root lockfile |

```text
backend/
  src/                  API, PDF worker, parser, and shared schema
  test/fixtures/        Synthetic demo resume and test PDFs
  test/                 Multipart API tests
  .env.example
frontend/
  src/                  Upload, preview, and static portfolio renderer
  test/                 Frontend unit tests
  e2e/                  Browser tests
  .env.example
docs/
  screenshots/          Application and portfolio captures
  assessment-audit.md   Requirement coverage and validation evidence
package.json            Root workspace commands
package-lock.json       Reproducible dependency versions
```

## Environment configuration

For custom settings, copy [backend/.env.example](backend/.env.example) or [frontend/.env.example](frontend/.env.example) to `.env` in its own workspace. Restart the corresponding server after changes. Rebuild the frontend after changing `VITE_` values for a production build.

| Backend variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | API listen address |
| `PORT` | `3001` | API port |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated browser origins |
| `MAX_UPLOAD_MB` | `5` | Maximum PDF size in MiB |
| `MAX_PDF_PAGES` | `12` | Maximum pages per PDF |
| `MAX_TEXT_CHARS` | `80000` | Maximum extracted characters per PDF |
| `PROCESSING_TIMEOUT_MS` | `8000` | PDF worker time limit |
| `UPLOAD_TIMEOUT_MS` | `15000` | Upload time limit |
| `MAX_CONCURRENT_UPLOADS` | `2` | Concurrent resume request limit |

| Frontend variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Empty | API origin without `/api`. An empty value uses the web app's origin. |
| `VITE_MAX_UPLOAD_MB` | `5` | Client upload limit in MiB. Match `MAX_UPLOAD_MB`. |
| `FOLIOFORGE_API_PROXY_TARGET` | `http://127.0.0.1:3001` | API target for the local Vite proxy |

If the API port changes, update the Vite proxy target. For a separately hosted API, set `VITE_API_BASE_URL` and allow the web app's exact origin in `CORS_ORIGINS`.

## API

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/health` | No body | `200` with `{"success":true,"data":{"status":"ok"}}` |
| `POST /api/portfolio/generate` | `multipart/form-data` with one PDF in the `resume` field | `200` with `success: true` and `data.profile` and `data.warnings` |

```sh
curl http://127.0.0.1:3001/api/health
curl -F "resume=@backend/test/fixtures/software-engineer.pdf;type=application/pdf" http://127.0.0.1:3001/api/portfolio/generate
```

Use `curl.exe` in Windows PowerShell if `curl` resolves to an alias.

The [profile schema](backend/src/validators/profile.ts) defines the available fields. Missing scalar fields are omitted and missing collections are empty arrays. Warnings explain skipped textless pages or an unrecognized name. Error responses contain `success: false` and an `error` with a `code` and `message`. Typical responses include `413` for size, `415` for invalid file type, `422` for unreadable PDFs, and `503` when the service is busy.

## Security

The API checks the file extension, declared type, and PDF signature. File, page, text, time, and concurrency limits bound processing. Uploads stay in memory, API responses use `Cache-Control: no-store`, and the browser releases the current preview when it is reset.

The renderer escapes resume text and allows validated HTTP(S) destinations for external profile and project links. The API does not fetch those links. A Content Security Policy allows only the bundled animation script by its build-time SHA-256 hash. The preview iframe runs with an opaque origin inside its sandbox.

## Screenshots

The screenshots use the [Avery Rivera synthetic resume](backend/test/fixtures/software-engineer.pdf).

![FolioForge upload screen](docs/screenshots/upload.png)

![FolioForge generated portfolio preview](docs/screenshots/preview.png)

| Stage | Screenshot |
| --- | --- |
| Selected resume | [Ready to generate](docs/screenshots/selected-resume.png) |
| Desktop portfolio | [Downloaded HTML opened offline](docs/screenshots/exported-portfolio.png) |
| Mobile portfolio | [Same HTML at a 390 px viewport](docs/screenshots/mobile-portfolio.png) |

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run test:frontend
npm run build
npx playwright install chromium
npm run test:browser
```

Browser tests start the compiled API and frontend on ports 4301 and 4317. Set `FOLIOFORGE_BROWSER_CHANNEL=chrome` to use an installed Chrome browser. Set `FOLIOFORGE_CAPTURE_SCREENSHOTS=1` during the browser run to refresh the README captures. The [assessment audit](docs/assessment-audit.md) records verified workflows, parser fixture coverage, and measured results.

## Limitations and future improvements

Scanned or outlined-text resumes need OCR or a new text-selectable export. Uncommon layouts or unfamiliar section headings can yield partial profiles. Future improvements include local OCR for image-only PDFs and broader layout and heading coverage backed by more synthetic fixtures.
