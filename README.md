# FolioForge

FolioForge turns a PDF resume into a professional portfolio website for the Work2Hire Full Stack Engineering assessment. Upload a resume or try the bundled synthetic sample, preview the result at three viewport widths, and download the website as a standalone HTML file.

React, TypeScript, Vite, and Tailwind CSS power the upload and preview interface. Node.js, Express, Multer, PDF.js, and Zod power the extraction API. Vitest, Supertest, and Playwright verify the API and browser workflows.

## Run locally

Use Node.js 22.19+ in the 22.x line, Node.js 24.x, or Node.js 26+, with npm 10 or later. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. The dev command starts the web interface and the API on port 3001. To preview the production build locally, stop the dev command, then run `npm run build` followed by `npm start`.

To serve only the API, run `npm run dev -w backend` or, after building, `npm run start -w backend`. For deployment, serve `frontend/dist` from a static host and either proxy `/api` to Express or set a separate API origin before building. [Vite static deployment guide](https://vite.dev/guide/static-deploy.html)

```sh
curl http://127.0.0.1:3001/api/health
curl -F "resume=@backend/test/fixtures/software-engineer.pdf;type=application/pdf" http://127.0.0.1:3001/api/portfolio/generate
npm run typecheck
npm test
```

Use `curl.exe` in PowerShell if `curl` resolves to a PowerShell alias.

## Screenshots

All screenshots use the bundled synthetic resume.

![FolioForge upload interface](docs/screenshots/upload.png)

![FolioForge desktop portfolio preview](docs/screenshots/preview.png)

[Exported portfolio opened offline](docs/screenshots/exported-portfolio.png) · [Mobile portfolio preview](docs/screenshots/mobile-preview.png)

## API

| Method and path | Request | Successful response |
| --- | --- | --- |
| `GET /api/health` | None | `200` with `{"success":true,"data":{"status":"ok"}}` |
| `POST /api/portfolio/generate` | `multipart/form-data` with one `resume` file of type `application/pdf` | `200` with `{"success":true,"data":{"profile":{…},"warnings":[]}}` |

The [Zod profile schema](backend/src/validators/profile.ts) defines the response. The profile contains optional identity and summary fields, contact details and links, education, work experience, internships, skills, projects, certifications, achievements, and awards. Entries can carry original date ranges, descriptions, technologies, and links where applicable. Missing scalar fields are omitted. Collection fields are empty arrays when the corresponding information is absent. Skills with an unclear category appear in `skills.general`. Items from combined awards and certification sections whose category is unclear appear under their original heading in `recognition` when present.

Each warning has a `code` and `message`. `PAGES_WITHOUT_TEXT` includes the skipped page numbers. `NAME_NOT_IDENTIFIED` indicates that the profile omits a name.

Errors use `{"success":false,"error":{"code":"…","message":"…"}}`. Clients can display the message and handle the code programmatically.

| Status | Example codes |
| --- | --- |
| `400` | `FILE_REQUIRED`, `EMPTY_UPLOAD`, `MALFORMED_MULTIPART`, `UNEXPECTED_UPLOAD_FIELD` |
| `403` / `404` | `ORIGIN_NOT_ALLOWED` / `NOT_FOUND` |
| `408` | `UPLOAD_TIMEOUT` |
| `413` | `UPLOAD_TOO_LARGE` |
| `415` | `MULTIPART_REQUIRED`, `PDF_REQUIRED`, `INVALID_PDF_SIGNATURE` |
| `422` | `INVALID_PDF`, `ENCRYPTED_PDF`, `EMPTY_PDF`, `NO_EXTRACTABLE_TEXT`, `UNRECOGNIZED_RESUME`, `PAGE_LIMIT_EXCEEDED`, `TEXT_LIMIT_EXCEEDED`, `PROCESSING_TIMEOUT` |
| `503` | `UPLOAD_BUSY`, with a `Retry-After` header |
| `500` | `INTERNAL_ERROR` or `PROCESSING_FAILED` |

## Configuration

Defaults work for the local project. To override them, copy [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example) to `.env` in their respective directories.

| Frontend variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Empty | API origin without a trailing `/api`. Empty uses the web app's origin. |
| `VITE_MAX_UPLOAD_MB` | `5` | Upload limit shown and enforced by the client. Match `MAX_UPLOAD_MB` on the backend. |
| `FOLIOFORGE_API_PROXY_TARGET` | `http://127.0.0.1:3001` | Upstream API for the local Vite development and preview servers. |

When the app calls a separate API origin, allow the app's exact browser origin in the backend's `CORS_ORIGINS`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | API listen address |
| `PORT` | `3001` | API port |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated browser origins. Use exact origins without trailing slashes. |
| `MAX_UPLOAD_MB` | `5` | Maximum PDF size in MiB |
| `MAX_PDF_PAGES` | `12` | Maximum pages per PDF |
| `MAX_TEXT_CHARS` | `80000` | Maximum extracted characters per PDF |
| `PROCESSING_TIMEOUT_MS` | `8000` | Time limit for extraction and parsing |
| `UPLOAD_TIMEOUT_MS` | `15000` | Time limit for the incoming upload |
| `MAX_CONCURRENT_UPLOADS` | `2` | Maximum in-flight resume requests |

## Implementation

Express handles routing and JSON responses. Multer accepts the file into memory after the route checks the request format and limits. The upload layer checks the filename extension, MIME type, and PDF header and end marker. A worker runs PDF.js and the deterministic TypeScript parser. The worker combines positioned text runs into rows, identifies common column layouts, and maps embedded link rectangles to their text. The parser uses section aliases and contextual rules to build entries and validates the result with Zod.

The service processes PDFs locally and discards the uploaded data when processing ends. It accepts HTTP(S) destinations for profile and project links and does not fetch them. Consumers should render profile fields as text and use the validated URL fields for anchors. The API does not log resume content or cache profile responses.

The browser validates the response with the same profile schema as the API. It renders a complete HTML document from React components and embeds the CSS and display font. One document supplies the sandboxed iframe, full preview, and download. Each viewport control changes the iframe's document width. The app scales the outer preview to fit the available space.

## Tests

The [API tests](backend/test/portfolio-api.test.ts) use actual multipart requests and [synthetic PDFs](backend/test/fixtures) that cover software engineering, research, and design resumes, including two-column and multipage layouts.

The [browser tests](frontend/e2e/folioforge.spec.ts) cover file selection and drop, real sample uploads, errors, sparse profiles, 375/768/1024/1440 px layouts, and standalone HTML downloads opened offline.

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Set `FOLIOFORGE_BROWSER_CHANNEL=chrome` to use an installed Chrome browser instead. Set `FOLIOFORGE_CAPTURE_SCREENSHOTS=1` to refresh the assessment screenshots during the browser run. [Playwright browser documentation](https://playwright.dev/docs/browsers)

The parser is heuristic. Uncommon layouts and section terminology, especially headings outside the English alias set, can lead to partial extraction. Scanned and outlined-text PDFs require OCR or a fresh text-selectable export. Summaries come from explicitly identified resume sections.
