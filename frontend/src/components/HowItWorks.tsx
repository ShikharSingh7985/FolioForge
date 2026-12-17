import { FileUp, PanelsTopLeft, ScanText } from "lucide-react";

const steps = [
  { icon: FileUp, title: "Upload a PDF", detail: "Start with a text-selectable résumé." },
  { icon: ScanText, title: "Preview your portfolio", detail: "Check the extracted details at three viewport sizes." },
  { icon: PanelsTopLeft, title: "Download your site", detail: "Open the standalone HTML file in any browser." },
];

export function HowItWorks() {
  return (
    <section className="how-it-works" id="how-it-works" aria-labelledby="how-title">
      <h2 id="how-title">How it works</h2>
      <ol className="how-steps">
        {steps.map(({ icon: Icon, title, detail }) => (
          <li className="how-step" key={title}>
            <span className="step-icon"><Icon aria-hidden="true" size={21} strokeWidth={1.7} /></span>
            <div><h3>{title}</h3><p>{detail}</p></div>
          </li>
        ))}
      </ol>
    </section>
  );
}
