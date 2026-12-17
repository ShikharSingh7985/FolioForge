import { useEffect, useRef } from "react";
import { Header } from "./Header";
import { UploadPage } from "./UploadPage";
import type { PortfolioResult } from "./UploadPage";

export function Landing({ onComplete }: { onComplete: (result: PortfolioResult) => void }) {
  const shell = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = shell.current;
    if (!element) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
    const progress = element.querySelector<HTMLElement>(".landing-progress");
    const spotlight = element.querySelector<HTMLElement>(".ambient-spotlight");
    const ambient = element.querySelector<HTMLElement>(".ambient-lights");
    const pipeline = element.querySelector<HTMLElement>(".pipeline");
    const uploadCard = element.querySelector<HTMLElement>(".upload-card");
    const drop = element.querySelector<HTMLElement>(".drop-zone");
    const primary = element.querySelector<HTMLButtonElement>(".generate-button");
    let frame = 0;
    let cursor: PointerEvent | undefined;
    let cleanup = () => {};

    function draw() {
      frame = 0;
      const scrollLimit = document.documentElement.scrollHeight - innerHeight;
      if (progress) progress.style.transform = "scaleX(" + (scrollLimit > 0 ? scrollY / scrollLimit : 0) + ")";
      const scrollOffset = Math.min(18, scrollY * 0.055);
      pipeline?.style.setProperty("--drift-y", scrollOffset + "px");

      if (!cursor) {
        spotlight?.style.removeProperty("opacity");
        ambient?.style.removeProperty("translate");
        pipeline?.style.removeProperty("--cursor-x");
        pipeline?.style.removeProperty("--cursor-y");
        uploadCard?.removeAttribute("data-tracking");
        drop?.removeAttribute("data-tracking");
        primary?.style.removeProperty("translate");
        return;
      }

      const { clientX: x, clientY: y, target } = cursor;
      const hit = target instanceof Element ? target : null;
      const xRatio = x / innerWidth - 0.5;
      const yRatio = y / innerHeight - 0.5;
      const surfaces = [uploadCard, drop].map((surface) => ({
        surface,
        bounds: hit && surface?.contains(hit) ? surface.getBoundingClientRect() : undefined,
      }));
      const buttonBounds = hit && primary?.contains(hit) && !primary.disabled
        ? primary.getBoundingClientRect() : undefined;

      if (spotlight) {
        spotlight.style.transform = "translate3d(" + x + "px," + y + "px,0)";
        spotlight.style.opacity = "1";
      }
      if (ambient) ambient.style.translate = xRatio * -22 + "px " + yRatio * -16 + "px";
      pipeline?.style.setProperty("--cursor-x", xRatio * 15 + "px");
      pipeline?.style.setProperty("--cursor-y", yRatio * 11 + "px");

      for (const { surface, bounds } of surfaces) {
        surface?.toggleAttribute("data-tracking", Boolean(bounds));
        if (!surface || !bounds) continue;
        const localX = x - bounds.left;
        const localY = y - bounds.top;
        surface.style.setProperty("--glow-x", localX + "px");
        surface.style.setProperty("--glow-y", localY + "px");
        if (surface === uploadCard) {
          surface.style.setProperty("--tilt-x", (0.5 - localY / bounds.height) * 2 + "deg");
          surface.style.setProperty("--tilt-y", (localX / bounds.width - 0.5) * 2 + "deg");
        }
      }

      if (primary && buttonBounds) {
        const dx = (x - buttonBounds.left - buttonBounds.width / 2) / buttonBounds.width;
        const dy = (y - buttonBounds.top - buttonBounds.height / 2) / buttonBounds.height;
        primary.style.translate = dx * 10 + "px " + dy * 6 + "px";
      } else {
        primary?.style.removeProperty("translate");
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw);
    }

    function configure() {
      cleanup();
      if (reduced.matches) return;
      const controller = new AbortController();
      const { signal } = controller;
      const observer = "IntersectionObserver" in window ? new IntersectionObserver((entries, activeObserver) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("has-entered");
          activeObserver.unobserve(entry.target);
        }
      }, { threshold: 0.12 }) : undefined;
      const guide = element?.querySelector(".how-it-works");
      if (guide) observer?.observe(guide);

      window.addEventListener("scroll", schedule, { passive: true, signal });
      window.addEventListener("resize", schedule, { passive: true, signal });
      if (finePointer.matches) {
        element?.addEventListener("pointermove", (event) => {
          if (event.pointerType !== "mouse") return;
          cursor = event;
          schedule();
        }, { passive: true, signal });
        element?.addEventListener("pointerleave", () => {
          cursor = undefined;
          schedule();
        }, { signal });
      }
      schedule();
      cleanup = () => {
        controller.abort();
        observer?.disconnect();
        cancelAnimationFrame(frame);
        cursor = undefined;
        draw();
        pipeline?.style.removeProperty("--drift-y");
      };
    }

    configure();
    reduced.addEventListener("change", configure);
    finePointer.addEventListener("change", configure);
    return () => {
      reduced.removeEventListener("change", configure);
      finePointer.removeEventListener("change", configure);
      cleanup();
    };
  }, []);

  return <div className="landing-shell" ref={shell}>
    <div className="landing-ambient" aria-hidden="true">
      <div className="ambient-lights"><i /><i /><i /></div>
      <div className="ambient-grid" />
      <div className="ambient-stars"><i /><i /><i /><i /><i /><i /></div>
      <div className="ambient-spotlight" />
    </div>
    <div className="landing-progress" aria-hidden="true" />
    <Header />
    <UploadPage onComplete={onComplete} />
  </div>;
}
