import { renderToStaticMarkup } from "react-dom/server.browser";
import type { Profile } from "@folioforge/backend/profile";
import portfolioStyles from "./portfolio.css?raw";
import displayFont from "@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2?inline";
import { PortfolioDocument } from "./PortfolioDocument";

const css = '@font-face{font-family:"Instrument Serif";src:url("' + displayFont +
  '") format("woff2");font-style:normal;font-weight:400;font-display:swap}' + portfolioStyles;

export function renderPortfolio(profile: Profile): string {
  const document = renderToStaticMarkup(<PortfolioDocument profile={profile} css={css} />);
  return /^<!doctype html>/iu.test(document) ? document : "<!doctype html>\n" + document;
}

export function portfolioFilename(name?: string): string {
  const slug = name?.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/gu, "").slice(0, 70).replace(/-+$/u, "");
  return slug ? slug + "-portfolio.html" : "portfolio.html";
}
