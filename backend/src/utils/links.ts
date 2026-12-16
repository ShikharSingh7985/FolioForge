const bareWebHost = /^(?:www\.|(?:[a-z]{2,3}\.)?linkedin\.com\/|github\.com\/)/iu;
const visibleUrlPattern = /(?:(?<![@\w./:,])|(?<=\b(?:portfolio|website|github|linkedin|repository|demo|url|link):))(?:https?:\/\/|www\.|(?:[a-z]{2,3}\.)?linkedin\.com\/|github\.com\/)[^\s<>"|,]+/giu;
// eslint-disable-next-line no-control-regex
const invalidUrlCharacters = /[\s\\\u0000-\u001F\u007F-\u009F]/u;

export function safeWebUrl(raw: string): string | undefined {
  const value = raw.trim();
  if (value.length > 2048 || invalidUrlCharacters.test(value)) return;
  const absolute = bareWebHost.test(value) ? "https://" + value : value;
  if (!/^https?:\/\//iu.test(absolute)) return;
  try {
    const url = new URL(absolute);
    if (url.username || url.password || !url.hostname.includes(".") || url.href.length > 2048) return;
    return url.href;
  } catch {
    return;
  }
}

function trimProsePunctuation(value: string): string {
  const trimmed = value.replace(/[.,;:!?]+$/u, "");
  const excess = trimmed.split(")").length - trimmed.split("(").length;
  const trailing = /\)+$/u.exec(trimmed)?.[0].length ?? 0;
  return trimmed.slice(0, trimmed.length - Math.min(trailing, Math.max(0, excess)));
}

export function visibleWebUrls(text: string): string[] {
  return Array.from(text.matchAll(visibleUrlPattern), ([value]) => safeWebUrl(trimProsePunctuation(value)))
    .filter((value): value is string => Boolean(value));
}

export function removeVisibleUrls(text: string): string {
  return text.replace(visibleUrlPattern, "").replace(/\s+[|·]\s*$/u, "").trim();
}

export function professionalNetwork(href: string): "linkedin" | "github" | undefined {
  const { hostname, pathname } = new URL(href);
  if ((hostname === "linkedin.com" || hostname.endsWith(".linkedin.com")) &&
      /^\/(?:in|pub)\/[^/]+\/?/iu.test(pathname)) return "linkedin";
  if (["github.com", "www.github.com"].includes(hostname) && /^\/[\w-]+\/?$/u.test(pathname) &&
      !/^\/(?:about|topics|explore|marketplace|orgs|search|login|settings)\/?$/iu.test(pathname)) return "github";
}
