import { ArrowDownToLine, ArrowLeft, ArrowUpRight, Check, Info } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PortfolioResult } from "./UploadPage";
import { PreviewFrame } from "./PreviewFrame";

export function PreviewPage({ result, onReset }: { result: PortfolioResult; onReset: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const resource = URL.createObjectURL(new Blob([result.html], { type: "text/html;charset=utf-8" }));
    setUrl(resource);
    return () => URL.revokeObjectURL(resource);
  }, [result.html]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <main className="site-width preview-page" id="main-content">
      <div className="preview-heading">
        <div className="preview-identity">
          <span className="success-status" role="status"><Check size={15} strokeWidth={2.4} aria-hidden="true" /> Portfolio ready</span>
          <h1 ref={heading} tabIndex={-1}>{result.profile.name ?? "Your portfolio"}</h1>
        </div>
        <div className="preview-actions">
          <button type="button" className="button button-quiet" onClick={onReset}><ArrowLeft size={16} aria-hidden="true" /> Generate another</button>
          <a className="button button-outline" href={url} target="_blank" rel="noopener noreferrer" aria-disabled={!url}>
            Open full preview <ArrowUpRight size={17} aria-hidden="true" />
          </a>
          <a className="button button-primary" href={url} download={result.filename} aria-disabled={!url}>
            <ArrowDownToLine size={18} aria-hidden="true" /> Download website
          </a>
        </div>
      </div>
      {result.warnings.length > 0 && <div className="warnings" role="status">
        <Info size={18} aria-hidden="true" />
        <ul>{result.warnings.map((warning, index) => <li key={index}>
          {warning.message} {warning.pages?.length ? "Skipped pages: " + warning.pages.join(", ") + "." : ""}
        </li>)}</ul>
      </div>}
      <PreviewFrame url={url} />
    </main>
  );
}
