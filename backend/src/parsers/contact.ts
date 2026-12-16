import { z } from "zod";
import type { ResumeLine } from "../types/resume.ts";
import { cleanText } from "../utils/text.ts";
import { professionalNetwork, removeVisibleUrls, safeWebUrl, visibleWebUrls } from "../utils/links.ts";
import type { Profile, ProfileLink } from "../validators/profile.ts";
import { readDates } from "./dates.ts";

const emailPattern = /[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9.-]+\.[a-z]{2,63}\b/iu;
const emailSchema = z.email();
const phonePattern = /(?<![\w./-])(?:\+\s*)?(?:\(\d{1,4}\)|\d{1,4})(?:[ .()-]*\d){6,14}(?:\s*(?:x|ext\.?)\s*\d{1,6})?(?![\w/-])/giu;
const linkLabel = /^(?:website|portfolio|personal site|blog|linkedin|github|gitlab|stackoverflow|behance|dribbble|kaggle|orcid|(?:live )?demo|repo(?:sitory)?|live site|source code|documentation)(?:\s+(?:profile|link))?$/iu;

export const rolePattern = /\b(?:developer|engineer(?:ing)?|analyst|architect|designer|consultant|manager|specialist|scientist|coordinator|intern(?:ship)?|assistant|associate|researcher|lead|director|officer|instructor|teacher|student|tester|administrator|technician|founder|accountant|bookkeeper|writer|editor|recruiter|marketer|nurse|therapist|dietitian|librarian|paramedic|pharmacist|physician|practitioner|auditor|strategist|graduate|freelancer|artist|product owner|operator|representative)\b/iu;

function phoneIn(text: string): string | undefined {
  const input = readDates(text, false).rest;
  for (const match of input.matchAll(phonePattern)) {
    const value = cleanText(match[0]);
    const main = value.replace(/\s*(?:x|ext\.?)\s*\d+$/iu, "");
    const digits = main.replace(/\D/gu, "");
    const date = readDates(main);
    if (digits.length >= 7 && digits.length <= 15 && !(date.dates && !date.rest) &&
        !/^(?:19|20)\d{2}[ .-](?:19|20)\d{2}$/u.test(main)) {
      return value;
    }
  }
}

export function lineLinks(line: ResumeLine): ProfileLink[] {
  const urls = [...new Set([...line.links.map(safeWebUrl), ...visibleWebUrls(line.text)])]
    .filter((url): url is string => Boolean(url));
  const label = removeVisibleUrls(line.text).replace(/:\s*$/u, "").trim();
  return urls.map((url) => ({ url, label: urls.length === 1 && linkLabel.test(label) ? label : undefined }));
}

function mailOrPhoneLink(raw: string, scheme: string): string {
  if (!raw.toLowerCase().startsWith(scheme)) return "";
  try {
    const value = decodeURIComponent(raw.slice(scheme.length).split("?")[0]);
    return scheme === "tel:" ? value.replace(/;ext=(\d{1,6})$/iu, " x$1") : value;
  } catch {
    return "";
  }
}

function headerFields(lines: ResumeLine[]): string[] {
  return lines.flatMap((line) => line.text.split(/\s*(?:[|•·]|\s+\/\s+)\s*/u)).filter(Boolean);
}

const locationPattern = /^\p{Lu}[\p{L} .’'-]{1,45},\s*\p{Lu}[\p{L} .’'-]{1,45}(?:,\s*\p{Lu}[\p{L} .’'-]{1,45})?$/u;

export function parseContact(header: ResumeLine[], section: ResumeLine[]): Profile["contact"] {
  const contact: Profile["contact"] = { links: [] };
  const lines = [...header, ...section];
  const fields = headerFields(lines);
  const seen = new Set<string>();
  for (const line of lines) {
    const email = [line.text.match(emailPattern)?.[0], ...line.links.map((url) => mailOrPhoneLink(url, "mailto:"))]
      .find((value) => value && emailSchema.safeParse(value).success);
    const phone = phoneIn(removeVisibleUrls(line.text)) ??
      line.links.map((url) => phoneIn(mailOrPhoneLink(url, "tel:"))).find(Boolean);
    contact.email ??= email;
    contact.phone ??= phone;
    for (const link of lineLinks(line)) {
      if (seen.has(link.url)) continue;
      seen.add(link.url);
      const network = professionalNetwork(link.url);
      if (network && !contact[network]) contact[network] = link.url;
      else contact.links.push(link);
    }
  }
  contact.location = fields
    .map((field) => /^(?:(?:location|address)\s*:\s*|based in\s*:?\s+)(.{2,100})$/iu.exec(field)?.[1])
    .find(Boolean) ?? fields.find((field) => locationPattern.test(field) && !rolePattern.test(field) &&
      /\p{Ll}/u.test(field.split(",")[0]));
  return contact;
}

const nameWord = /^(?:\p{Lu}\p{M}*[\p{L}\p{M}]*\.?|[\p{Lo}][\p{L}\p{M}]*)(?:[-’'](?:[\p{L}\p{M}]+))*$/u;
const nameParticle = /^(?:da|das|de|del|den|der|di|dos|du|la|le|van|von|bin|binti|al|el)$/u;
const documentLabel = /\b(?:résumé|resume|curriculum vitae|portfolio|contact|email|phone|mobile|objective|qualifications|references)\b/iu;

function possibleName(value: string, explicit: boolean): boolean {
  if (value.length > 100 || documentLabel.test(value) || rolePattern.test(value)) return false;
  const words = value.split(/\s+/u);
  return (explicit ? words.length >= 1 : words.length >= 2 || /^\p{Script=Han}{2,5}$/u.test(value)) &&
    words.length <= 7 && words.every((word) => explicit ? /^[\p{L}\p{M}.'’-]+$/u.test(word) :
      nameWord.test(word) || nameParticle.test(word));
}

export function parseIdentity(header: ResumeLine[], location?: string): Pick<Profile, "name" | "headline"> {
  const ranked = [...header].sort((a, b) => b.size - a.size || a.y - b.y);
  const nameFields = headerFields(ranked);
  const explicit = nameFields.map((field) => /^name\s*:\s*(.+)$/iu.exec(field)?.[1])
    .find((value) => value !== undefined && possibleName(value, true));
  const name = explicit ?? nameFields.find((field) => field !== location && !linkLabel.test(field) &&
    !/\b(?:university|college|school|institute|technologies|solutions|inc|ltd)\b/iu.test(field) && possibleName(field, false));
  const fields = headerFields(header);
  const headline = fields.map((field) => /^(?:headline|professional title|job title)\s*:\s*(.{2,150})$/iu.exec(field)?.[1])
    .find(Boolean) ?? fields.find((field) => field !== name && field !== location && field.length <= 100 &&
    !documentLabel.test(field) && !/[@:!?]|\.\s/u.test(field) && rolePattern.test(field) &&
    !visibleWebUrls(field).length && !readDates(field, false).dates);
  return { name, headline };
}
