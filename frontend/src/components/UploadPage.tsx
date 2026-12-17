import { ArrowRight, Check, CircleAlert, FileText, FileUp, LoaderCircle, Play, ShieldCheck, X } from "lucide-react";
import { AnimatePresence, m, useIsPresent, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, DragEvent } from "react";
import { generatePortfolio } from "../lib/api";
import type { GenerationResult } from "../lib/api";
import { checkFile, formatFileSize, getSampleResume, maxUploadMB } from "../lib/resume-file";
import { ConversionPipeline } from "./ConversionPipeline";
import { HowItWorks } from "./HowItWorks";

const phaseLabels = {
  sample: "Loading sample PDF…",
  uploading: "Uploading resume…",
  processing: "Extracting resume details…",
  rendering: "Assembling your website…",
};
type Phase = keyof typeof phaseLabels;
export type PortfolioResult = GenerationResult & { html: string; filename: string };

function HeadlineLine({ words, start }: { words: string[]; start: number }) {
  return words.map((word, index) => <span key={word}>
    {index > 0 && " "}
    <span className="headline-word" style={{ "--word": start + index } as CSSProperties}>{word}</span>
  </span>);
}

function FileState({ file, dragging, busy, onRemove }: {
  file?: File; dragging: boolean; busy: boolean; onRemove: () => void;
}) {
  const present = useIsPresent();
  const reduced = useReducedMotion();

  return <m.div className="file-state" inert={!present}
    initial={reduced ? false : { opacity: 0, y: 7, scale: 0.985 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={reduced ? { opacity: 1 } : { opacity: 0, y: -5, scale: 0.985 }}
    transition={{ duration: reduced ? 0 : 0.2, ease: "easeOut" }}>
    {file ? <div className="selected-file">
      <span className="selected-icon">
        <FileText aria-hidden="true" size={23} strokeWidth={1.7} />
        <Check className="selection-check" size={14} strokeWidth={2.4} aria-hidden="true" />
      </span>
      <div className="file-info">
        <strong>{file.name}</strong>
        <span>{dragging ? "Drop to replace" : "PDF · " + formatFileSize(file.size)}</span>
      </div>
      <button className="icon-button remove-file" type="button" aria-label="Remove selected PDF" onClick={onRemove} disabled={busy}>
        <X size={17} aria-hidden="true" />
      </button>
    </div> : <>
      <FileUp className="drop-icon" size={29} strokeWidth={1.55} aria-hidden="true" />
      <strong>{dragging ? "Drop your PDF here" : "Drag and drop your PDF"}</strong>
      <span className="drop-hint">PDF up to {maxUploadMB} MB</span>
    </>}
  </m.div>;
}

export function UploadPage({ onComplete }: { onComplete: (result: PortfolioResult) => void }) {
  const [file, setFile] = useState<File>();
  const [error, setError] = useState<string>();
  const [phase, setPhase] = useState<Phase>();
  const [dragging, setDragging] = useState(false);
  const active = useRef<AbortController | undefined>(undefined);
  const dragDepth = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const generateButton = useRef<HTMLButtonElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const busy = phase !== undefined;

  useEffect(() => () => active.current?.abort(), []);

  function choose(files: FileList | File[]) {
    if (active.current || files.length === 0) return;
    if (files.length > 1) {
      setError("Choose one PDF resume at a time.");
      return;
    }
    const selected = files[0];
    const problem = checkFile(selected);
    setError(problem);
    if (!problem) {
      setFile(selected);
      requestAnimationFrame(() => generateButton.current?.focus());
    }
  }

  function removeFile() {
    setFile(undefined);
    setError(undefined);
    requestAnimationFrame(() => chooseButton.current?.focus());
  }

  async function run(input: File | "sample") {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setError(undefined);
    try {
      let selected = input;
      if (selected === "sample") {
        setPhase("sample");
        selected = await getSampleResume(request.signal);
        request.signal.throwIfAborted();
        setFile(selected);
      }
      setPhase("uploading");
      const result = await generatePortfolio(selected, request.signal, () => {
        if (active.current === request) setPhase("processing");
      });
      request.signal.throwIfAborted();
      setPhase("rendering");
      const { renderPortfolio, portfolioFilename } = await import("../portfolio/render");
      request.signal.throwIfAborted();
      onComplete({ ...result, html: renderPortfolio(result.profile), filename: portfolioFilename(result.profile.name) });
    } catch (problem) {
      if (request.signal.aborted) return;
      setError(problem instanceof Error ? problem.message : "Could not generate the portfolio. Please try again.");
    } finally {
      if (active.current === request) {
        active.current = undefined;
        setPhase(undefined);
        if (request.signal.aborted) requestAnimationFrame(() => (generateButton.current?.disabled ? chooseButton : generateButton).current?.focus());
      }
    }
  }

  function enterDrop(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    if (active.current) return;
    dragDepth.current++;
    setDragging(true);
  }

  function leaveDrop(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    choose(event.dataTransfer.files);
  }

  return (
    <main className="site-width landing" id="main-content" data-phase={phase}>
      <div className="landing-grid">
        <div className="landing-intro">
          <div className="hero-format"><FileText size={15} aria-hidden="true" /> PDF <ArrowRight size={13} aria-hidden="true" /> HTML</div>
          <h1 tabIndex={-1}><HeadlineLine words={["Your", "résumé."]} start={0} /><br />{" "}
            <span className="headline-accent"><HeadlineLine words={["Built", "for", "the", "web."]} start={2} /></span>
          </h1>
          <p className="landing-lede">Turn your résumé into a polished portfolio. Preview it on any device and take the standalone website with you.</p>
          <ConversionPipeline />
        </div>

        <section className="upload-card" aria-labelledby="upload-title">
          <div className="upload-heading">
            <span className="upload-heading-icon"><FileUp aria-hidden="true" size={22} strokeWidth={1.7} /></span>
            <div><h2 id="upload-title">Upload your resume</h2><p>A text-selectable PDF works best.</p></div>
          </div>
          <input
            ref={fileInput}
            aria-label="Resume PDF"
            type="file"
            accept=".pdf,application/pdf"
            hidden
            onChange={(event) => {
              if (event.currentTarget.files) choose(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
          />
          <div
            className={"drop-zone" + (dragging ? " is-dragging" : "") + (file ? " has-file" : "")}
            onDragEnter={enterDrop}
            onDragLeave={leaveDrop}
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes("Files")) {
                event.preventDefault();
                event.dataTransfer.dropEffect = busy ? "none" : "copy";
              }
            }}
            onDrop={drop}
          >
            <svg className="drop-rail" aria-hidden="true"><rect x=".5" y=".5" rx="12" /></svg>
            <div className="file-state-stack">
              <AnimatePresence initial={false}>
                <FileState key={file ? [file.name, file.size, file.lastModified].join(":") : "empty"}
                  file={file} busy={busy} dragging={dragging} onRemove={removeFile} />
              </AnimatePresence>
            </div>
            <button
              className={file ? "button replace-file" : "button button-outline choose-file"}
              type="button"
              ref={chooseButton}
              onClick={() => fileInput.current?.click()}
              disabled={busy}
            >{file ? "Replace PDF" : "Choose PDF"}</button>
          </div>

          {error && <div className="upload-error" role="alert"><CircleAlert size={18} aria-hidden="true" /><p>{error}</p></div>}
          <div className="upload-actions">
            <button
              className="button button-primary generate-button"
              type="button"
              ref={generateButton}
              onClick={() => { if (file) void run(file); }}
              disabled={!file || busy}
            >
              {busy ? <LoaderCircle className="loading-spinner" size={17} aria-hidden="true" /> : null}
              {busy ? phaseLabels[phase] : "Generate portfolio"}
              {!busy && <ArrowRight size={17} aria-hidden="true" />}
            </button>
            {busy && <button className="button button-outline cancel-button" type="button" onClick={() => active.current?.abort()}>Cancel</button>}
          </div>
          <span className="sr-only" role="status">{busy ? phaseLabels[phase] : file ? "PDF selected" : ""}</span>
          <div className="sample-row">
            <button className="sample-button" type="button" onClick={() => void run("sample")} disabled={busy}>
              <Play aria-hidden="true" size={15} /> Try a sample resume
            </button>
          </div>
          <p className="privacy-note"><ShieldCheck aria-hidden="true" size={15} strokeWidth={1.8} /> Your PDF is processed in memory.</p>
        </section>
      </div>
      <HowItWorks />
    </main>
  );
}
