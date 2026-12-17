(() => {
  "use strict";

  const root = document.documentElement;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const nav = document.querySelector(".portfolio-nav");
  const progress = document.querySelector(".portfolio-progress");
  const menu = document.querySelector(".mobile-nav");
  const links = [...nav.querySelectorAll("nav a[href^='#']")];
  const sections = [...new Set(links.map((link) => document.getElementById(link.hash.slice(1))))].filter(Boolean);
  const timelines = [...document.querySelectorAll(".timeline")];
  const hero = document.querySelector(".portfolio-hero");
  const identity = document.querySelector(".identity-art");
  let lifecycle;
  let effects;
  let observer;
  let frame = 0;
  let scrollDirty = true;
  let pointerDirty = false;
  let pointer;
  let surface;
  let currentSection;

  function updateScroll() {
    const navHeight = nav.offsetHeight;
    const scrollLimit = root.scrollHeight - innerHeight;
    const position = scrollY;
    const scrollRatio = scrollLimit > 0 ? Math.max(0, Math.min(1, position / scrollLimit)) : 0;
    const threshold = navHeight + Math.min(108, innerHeight * 0.18);
    const visible = sections.filter((section) => section.getBoundingClientRect().top <= threshold).at(-1);
    const active = (scrollLimit > 0 && scrollRatio > 0.995 ? sections.at(-1) : visible)?.id;
    const timelineProgress = reduced.matches ? [] : timelines.map((timeline) => {
      const bounds = timeline.getBoundingClientRect();
      return Math.max(0, Math.min(1, (innerHeight * 0.82 - bounds.top) / Math.max(1, bounds.height)));
    });

    nav.toggleAttribute("data-scrolled", position > 12);
    root.style.setProperty("--navbar-height", navHeight + "px");
    if (!reduced.matches) {
      progress.style.transform = "scaleX(" + scrollRatio + ")";
      identity.style.setProperty("--scroll-drift", Math.min(19, position * 0.06) + "px");
      timelines.forEach((timeline, index) => timeline.style.setProperty("--timeline-progress", timelineProgress[index]));
    }
    if (active === currentSection) return;
    currentSection = active;
    for (const link of links) {
      if (active && link.hash === "#" + active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  }

  function updatePointer() {
    const next = pointer?.target instanceof Element ? pointer.target.closest(".project, .portfolio-hero") : null;
    if (surface !== next) surface?.removeAttribute("data-tracking");
    surface = next;
    if (!surface) return;
    const bounds = surface.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (pointer.clientX - bounds.left) / bounds.width));
    const y = Math.max(0, Math.min(1, (pointer.clientY - bounds.top) / bounds.height));
    surface.style.setProperty("--light-x", x * 100 + "%");
    surface.style.setProperty("--light-y", y * 100 + "%");
    surface.style.setProperty("--rotate-x", (0.5 - y) * 3 + "deg");
    surface.style.setProperty("--rotate-y", (x - 0.5) * 3 + "deg");
    if (surface === hero) {
      identity.style.setProperty("--identity-x", (x - 0.5) * 17 + "px");
      identity.style.setProperty("--identity-y", (y - 0.5) * 12 + "px");
    }
    surface.setAttribute("data-tracking", "");
  }

  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (scrollDirty) updateScroll();
      if (pointerDirty) updatePointer();
      scrollDirty = pointerDirty = false;
    });
  }

  function onScroll() {
    scrollDirty = true;
    // Scrolling can move the element away from an otherwise stationary cursor.
    pointer = undefined;
    pointerDirty = Boolean(surface);
    schedule();
  }

  function configure() {
    effects?.abort();
    observer?.disconnect();
    surface?.removeAttribute("data-tracking");
    surface = pointer = undefined;
    effects = new AbortController();
    const { signal } = effects;
    root.toggleAttribute("data-motion-enabled", !reduced.matches);
    onScroll();
    if (reduced.matches) return;

    if ("IntersectionObserver" in window) {
      const targets = document.querySelectorAll(
        ".section-heading, .project, .timeline-entry, .education-entry, .skills-groups > div, .recognition-group, .contact-panel",
      );
      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("motion-enter");
          observer.unobserve(entry.target);
        }
      }, { threshold: 0.02 });
      for (const target of targets) if (!target.classList.contains("motion-enter")) observer.observe(target);
    }

    if (finePointer.matches) {
      document.addEventListener("pointermove", (event) => {
        if (event.pointerType !== "mouse") return;
        pointer = event;
        pointerDirty = true;
        schedule();
      }, { passive: true, signal });
      root.addEventListener("pointerleave", () => {
        pointer = undefined;
        pointerDirty = true;
        schedule();
      }, { signal });
    }
  }

  function start() {
    if (lifecycle) return;
    lifecycle = new AbortController();
    const { signal } = lifecycle;
    root.setAttribute("data-portfolio-ready", "");
    configure();
    reduced.addEventListener("change", configure, { signal });
    finePointer.addEventListener("change", configure, { signal });
    addEventListener("scroll", onScroll, { passive: true, signal });
    addEventListener("resize", onScroll, { passive: true, signal });
    menu?.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest("a[href^='#']")) {
        menu.open = false;
        menu.querySelector("summary").focus({ preventScroll: true });
      }
    }, { signal });
  }

  addEventListener("pagehide", () => {
    observer?.disconnect();
    lifecycle?.abort();
    effects?.abort();
    lifecycle = undefined;
    cancelAnimationFrame(frame);
    frame = 0;
  });
  addEventListener("pageshow", start);
  start();
})();
