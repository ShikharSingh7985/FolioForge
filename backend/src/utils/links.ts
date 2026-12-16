const visibleUrlPattern = /(?:(?<![@\w./])https?:\/\/|(?<![@\w./:])(?:www\.|(?:[a-z]{2,3}\.)?linkedin\.com\/|github\.com\/))[^\s<>"|,]+/giu;

export function safeWebUrl(raw: string): string | undefined {
  let value = raw.trim().replace(/[.,;:!?]+$/u, "");
  while (value.endsWith(")") && value.split(")").length > value.split("(").length) {
    value = value.slice(0, -1);
  }
  if (value.length > 2048 || /[\s\\\u0000-\u001F\u007F-\u009F]/u.test(value)) return;
  if (/^(?:www\.|(?:[a-z]{2,3}\.)?linkedin\.com\/|github\.com\/)/iu.test(value)) value = "https://" + value;
  const url = URL.parse(value);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      !url.hostname.includes(".")) return;
  return url.href;
}

export function visibleWebUrls(text: string): string[] {
  return Array.from(text.matchAll(visibleUrlPattern), ([value]) => safeWebUrl(value))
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
