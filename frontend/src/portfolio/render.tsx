import { renderToStaticMarkup } from "react-dom/server.browser";
import type { Profile } from "@folioforge/backend/profile";
import portfolioStyles from "./portfolio.css?raw";
import motionStyles from "./portfolio-motion.css?raw";
import displayFont from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?inline";
import fontLicense from "@fontsource-variable/geist/LICENSE?raw";
import motion from "virtual:portfolio-motion";
import { PortfolioDocument } from "./PortfolioDocument";

const css = "/*\n" + fontLicense.replaceAll("*/", "* /") + '\n*/\n@font-face{font-family:"Geist Variable";src:url("' + displayFont +
  '") format("woff2");font-style:normal;font-weight:100 900;font-display:swap}' + portfolioStyles + motionStyles;

export function renderPortfolio(profile: Profile): string {
  const document = renderToStaticMarkup(<PortfolioDocument profile={profile} css={css} motion={motion} />);
  return /^<!doctype html>/iu.test(document) ? document : "<!doctype html>\n" + document;
}

export function portfolioFilename(name?: string): string {
  const slug = name?.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/gu, "").slice(0, 70).replace(/-+$/u, "");
  return slug ? slug + "-portfolio.html" : "portfolio.html";
}
