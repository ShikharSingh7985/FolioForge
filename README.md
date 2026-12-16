# FolioForge

FolioForge turns a PDF resume into structured portfolio data for the Work2Hire Full Stack Engineering assessment. Phase 1 delivers the extraction API. The portfolio UI will consume the profile returned by this API.

## Run locally

Use Node.js 22.19+ in the 22.x line, Node.js 24.x, or Node.js 26+, with npm 10 or later. Run these commands from the repository root.

```sh
npm ci
npm run dev
```

The API listens at `http://127.0.0.1:3001`. Defaults work for local development. To override them, copy [backend/.env.example](backend/.env.example) to `backend/.env` and edit the values. A production build runs with `npm run build` followed by `npm start`.

```sh
curl http://127.0.0.1:3001/api/health
curl -F "resume=@backend/test/fixtures/software-engineer.pdf;type=application/pdf" http://127.0.0.1:3001/api/portfolio/generate
npm run typecheck
npm test
```

Use `curl.exe` in PowerShell if `curl` resolves to a PowerShell alias.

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

The [API tests](backend/test/portfolio-api.test.ts) use Vitest, Supertest, and synthetic PDFs under [backend/test/fixtures](backend/test/fixtures). The fixtures cover software engineering, research, and design resumes, including two-column and multipage layouts.

The parser is heuristic. Uncommon layouts and section terminology, especially headings outside the English alias set, can lead to partial extraction. Scanned and outlined-text PDFs require OCR or a fresh text-selectable export. Summaries come from explicitly identified resume sections.
