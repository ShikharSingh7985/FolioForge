import { ArrowDown } from "lucide-react";

export function Header({ showGuide }: { showGuide: boolean }) {
  return (
    <header className="site-header">
      <div className="site-width flex items-center justify-between gap-4">
        <a className="wordmark" href="./" aria-label="FolioForge home">
          <img alt="" src={import.meta.env.BASE_URL + "folioforge.svg"} width="36" height="36" />
          <span>Folio<span className="wordmark-accent">Forge</span></span>
        </a>
        {showGuide && <a className="header-link" href="#how-it-works">How it works <ArrowDown size={14} aria-hidden="true" /></a>}
      </div>
    </header>
  );
}
