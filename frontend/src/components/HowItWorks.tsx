import { FileUp, PanelsTopLeft, ScanText } from "lucide-react";

const steps = [
  { icon: FileUp, title: "Upload a PDF", detail: "Choose a resume with selectable text." },
  { icon: ScanText, title: "Extract the essentials", detail: "FolioForge organizes your experience, skills, projects, and more." },
  { icon: PanelsTopLeft, title: "Take your website", detail: "Preview it at any size and download it as a single HTML file." },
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
