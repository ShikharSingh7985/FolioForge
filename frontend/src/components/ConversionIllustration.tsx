import { ArrowRight, FileText } from "lucide-react";

export function ConversionIllustration() {
  return (
    <div className="conversion-art" aria-hidden="true">
      <div className="illustration-orbit" />
      <div className="illustration-paper">
        <span className="illustration-file"><FileText size={19} strokeWidth={1.7} /></span>
        <span className="illustration-format">PDF</span>
        <i /><i /><i />
      </div>
      <span className="illustration-arrow"><ArrowRight size={18} strokeWidth={1.8} /></span>
      <div className="illustration-browser">
        <div className="illustration-browser-bar"><i /><i /><i /></div>
        <div className="illustration-browser-hero"><i /><i /><i /></div>
        <div className="illustration-browser-body"><i /><i /><i /><i /></div>
      </div>
    </div>
  );
}
