import { useState } from "react";
import { Landing } from "./components/Landing";
import { PreviewPage } from "./components/PreviewPage";
import type { PortfolioResult } from "./components/UploadPage";

export function App() {
  const [portfolio, setPortfolio] = useState<PortfolioResult>();
  function reset() {
    setPortfolio(undefined);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      document.querySelector<HTMLElement>("#main-content h1")?.focus({ preventScroll: true });
    });
  }
  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      {portfolio ? <PreviewPage result={portfolio} onReset={reset} /> : <Landing onComplete={setPortfolio} />}
    </>
  );
}
