import { FileText, Layers3 } from "lucide-react";

export function ConversionPipeline() {
  return (
    <div className="pipeline" aria-hidden="true">
      <div className="pipeline-grid" />
      <div className="pipeline-source">
        <div className="source-title"><FileText size={14} /> resume.pdf</div>
        <div className="source-lines"><i /><i /><i /><i /><i /><i /></div>
      </div>
      <div className="pipeline-transfer">
        <span className="transfer-line" /><span className="transfer-core"><Layers3 size={21} strokeWidth={1.6} /></span>
        <span className="transfer-line" />
      </div>
      <div className="pipeline-output">
        <div className="output-bar"><span /><span /><span /><strong>portfolio.html</strong></div>
        <div className="output-hero"><i /><i /><i /><b /></div>
        <div className="output-layout"><i /><i /><i /></div>
      </div>
    </div>
  );
}
