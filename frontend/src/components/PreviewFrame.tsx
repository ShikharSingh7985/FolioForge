import { Monitor, Smartphone, Tablet } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";

const devices = [
  { label: "Desktop", width: 1180, icon: Monitor },
  { label: "Tablet", width: 768, icon: Tablet },
  { label: "Mobile", width: 375, icon: Smartphone },
] as const;

export function PreviewFrame({ url }: { url: string | undefined }) {
  const [width, setWidth] = useState<number>(() => {
    if (window.innerWidth < 620) return 375;
    if (window.innerWidth < 900) return 768;
    return 1180;
  });
  const stage = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);
  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    setAvailableWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const scale = availableWidth ? Math.min(1, availableWidth / width) : 1;

  return (
    <section className="preview-workspace" aria-labelledby="preview-title">
      <div className="preview-toolbar">
        <h2 id="preview-title">Portfolio preview</h2>
        <div className="viewport-switch" role="group" aria-label="Preview viewport">
          {devices.map(({ icon: Icon, label, width: value }) => (
            <button key={label} type="button" aria-pressed={value === width} onClick={() => setWidth(value)}>
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
        <span className="viewport-size" aria-live="polite">{width} px</span>
      </div>
      <div className="frame-pad">
        <div className="frame-stage" ref={stage}>
          <div className="browser-frame" style={{ width: width * scale }}>
            <div className="browser-bar" aria-hidden="true"><i /><i /><i /></div>
            <div className="frame-window">
              {url && <iframe
                title="Generated portfolio"
                src={url}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                width={width}
                style={{ height: (100 / scale) + "%", transform: "scale(" + scale + ")" }}
              />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
