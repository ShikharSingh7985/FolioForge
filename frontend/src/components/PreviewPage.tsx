import { ArrowDownToLine, ArrowLeft, ArrowUpRight, Check, Info, Monitor, Smartphone, Tablet } from "lucide-react";
import { m, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { PortfolioResult } from "./UploadPage";
import { PreviewFrame } from "./PreviewFrame";

const devices = [
  { label: "Desktop", width: 1180, icon: Monitor },
  { label: "Tablet", width: 768, icon: Tablet },
  { label: "Mobile", width: 375, icon: Smartphone },
] as const;

export function PreviewPage({ result, onReset }: { result: PortfolioResult; onReset: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const resetDownload = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [url, setUrl] = useState<string>();
  const [downloading, setDownloading] = useState(false);
  const [width, setWidth] = useState<number>(() => window.innerWidth < 620 ? 375 : window.innerWidth < 900 ? 768 : 1180);
  const reduced = useReducedMotion();

  useEffect(() => {
    const resource = URL.createObjectURL(new Blob([result.html], { type: "text/html;charset=utf-8" }));
    setUrl(resource);
    return () => URL.revokeObjectURL(resource);
  }, [result.html]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
    return () => clearTimeout(resetDownload.current);
  }, []);

  function announceDownload() {
    if (!url) return;
    setDownloading(true);
    clearTimeout(resetDownload.current);
    resetDownload.current = setTimeout(() => setDownloading(false), 2200);
  }

  return (
    <main className="preview-page" id="main-content">
      <header className="preview-toolbar">
        <div className="preview-identity">
          <img alt="" src={import.meta.env.BASE_URL + "folioforge.svg"} width="36" height="36" />
          <div className="preview-title">
            <h1 ref={heading} tabIndex={-1}>{result.profile.name ?? "Your portfolio"}</h1>
            <span className="success-status" role="status">Portfolio ready</span>
          </div>
        </div>
        <div className="viewport-switch" role="group" aria-label="Preview viewport">
          {devices.map(({ icon: Icon, label, width: value }) => (
            <button key={label} type="button" aria-label={label} aria-pressed={value === width} title={label} onClick={() => setWidth(value)}>
              {value === width && <m.i className="viewport-indicator" aria-hidden="true"
                layoutId={reduced ? undefined : "active-viewport"} transition={{ duration: 0.26, ease: "easeOut" }} />}
              <Icon size={16} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
        <div className="preview-actions">
          <button type="button" className="button button-quiet" onClick={onReset} aria-label="Generate another" title="Generate another">
            <ArrowLeft size={16} aria-hidden="true" /><span>Generate another</span>
          </button>
          <a className="button button-outline" href={url} target="_blank" rel="noopener noreferrer" aria-disabled={!url}
            aria-label="Open full preview" title="Open full preview">
            <ArrowUpRight size={16} aria-hidden="true" /><span>Open full preview</span>
          </a>
          <a className={"button button-primary" + (downloading ? " download-started" : "")}
            href={url} download={result.filename} aria-disabled={!url} onClick={announceDownload}
            aria-label="Download website" title={downloading ? "Download started" : "Download website"}>
            {downloading ? <Check size={17} aria-hidden="true" /> : <ArrowDownToLine size={17} aria-hidden="true" />}
            <span>Download website</span>
          </a>
        </div>
        <span className="sr-only" role="status">{downloading ? "Download started" : ""}</span>
      </header>
      {result.warnings.length > 0 && <div className="warnings" role="status">
        <Info size={18} aria-hidden="true" />
        <ul>{result.warnings.map((warning, index) => <li key={index}>
          {warning.message} {warning.pages?.length ? "Skipped pages: " + warning.pages.join(", ") + "." : ""}
        </li>)}</ul>
      </div>}
      <PreviewFrame url={url} width={width} filename={result.filename} />
    </main>
  );
}
