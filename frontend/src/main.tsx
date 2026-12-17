import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { domMax, LazyMotion, MotionConfig } from "motion/react";
import "@fontsource-variable/geist";
import { App } from "./App";
import "./styles.css";
import "./motion.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user"><App /></MotionConfig>
    </LazyMotion>
  </StrictMode>,
);
