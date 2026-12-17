import { FileCode2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

export function PreviewFrame({ url, width, filename }: { url?: string; width: number; filename: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLIFrameElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    setAvailableWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!url || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = preview.current?.animate(
      [{ opacity: 0.68 }, { opacity: 1 }],
      { duration: 280, easing: "ease-out" },
    );
    return () => animation?.cancel();
  }, [url, width]);

  const frameBorders = 2;
  const scale = availableWidth > frameBorders ? Math.min(1, (availableWidth - frameBorders) / width) : 1;

  return (
    <section className="preview-canvas" aria-label="Portfolio preview">
      <div className="frame-stage" ref={stage}>
        <div className="browser-frame" style={{ width: width * scale + frameBorders }}>
          <div className="browser-bar">
            <div className="browser-dots" aria-hidden="true"><i /><i /><i /></div>
            <div className="browser-path" title={filename}><FileCode2 size={13} aria-hidden="true" /><span>{filename}</span></div>
            <span className="viewport-size" aria-live="polite">{width} px</span>
          </div>
          <div className="frame-window">
            {url && <iframe
              ref={preview}
              title="Generated portfolio"
              src={url}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              referrerPolicy="no-referrer"
              width={width}
              style={{ height: (100 / scale) + "%", transform: "translateX(-50%) scale(" + scale + ")" }}
            />}
          </div>
        </div>
      </div>
    </section>
  );
}
