import type { ResumeLine } from "../types/resume.ts";
import { bulletPattern, cleanText, uniqueText } from "../utils/text.ts";
import { removeVisibleUrls } from "../utils/links.ts";
import type { Profile } from "../validators/profile.ts";
import { lineLinks, rolePattern } from "./contact.ts";
import { readDates } from "./dates.ts";

const degreePattern = /\b(?:bachelor(?:'s)?|master(?:'s)?|doctorate|doctoral|degree|diploma|baccalaureate|ph\.?\s*d\.?|b\.?\s*(?:tech|eng|sc|com|ba|e|s|a)|m\.?\s*(?:tech|eng|sc|com|ba|e|s|a)|bca|mca|ged|gce)\b/iu;
const schoolPattern = /(?<!\p{L})(?:academy|college|universit[yé]|institut[eo]|polytechnic|school|conservatory)(?!\p{L})/iu;
const companyPattern = /\b(?:inc|llc|ltd|corp|corporation|limited|technologies|labs|solutions|systems|company|gmbh)\.?$/iu;
const sentenceStart = /^(?:achieved|analy[sz]ed|assisted|built|collaborated|conducted|contributed|created|deployed|designed|developed|directed|generated|graduated|helped|implemented|improved|increased|led|maintained|managed|organi[sz]ed|optimi[sz]ed|reduced|responsible for|supported|tested|trained|used|worked)\b/iu;
const techLabel = /^(?:(?:tools\s*(?:and|&)\s*)?technolog(?:y|ies)(?: used)?|tech(?:nology)? stack|stack|tools(?: used)?|built with|languages(?: and tools)?)(?:\s*[:–—-]\s*|\s+(?=[\p{L}#.+]))/iu;

function splitFields(text: string): string[] {
  return text.split(/\s*(?:[|•·]|\s+[@–—-]\s+)\s*/u).map(cleanText).filter(Boolean);
}

function likelyHeading(text: string): boolean {
  return text.length >= 2 && text.length <= 115 && /\p{L}/u.test(text) &&
    !bulletPattern.test(text) && !sentenceStart.test(text) && !/[!?]$/u.test(text) &&
    !/\.\s/u.test(text) && !/\b(?:https?:\/\/|www\.)/iu.test(text);
}

function paragraphGap(a: ResumeLine, b: ResumeLine): boolean {
  return b.y < a.y || b.y - a.y > Math.max(a.size, b.size) * 1.85;
}

function joinWrappedBullets(lines: ResumeLine[]): ResumeLine[] {
  const merged: ResumeLine[] = [];
  let bullet: ResumeLine | undefined;
  let previous: ResumeLine | undefined;
  for (const line of lines) {
    const startsBullet = bulletPattern.test(line.text);
    const fieldLabel = /^[\p{L}][\p{L}\s&/]{1,32}:/u.test(line.text);
    if (bullet && previous && !startsBullet && !fieldLabel && line.x > bullet.x + 5 &&
        !paragraphGap(previous, line) && Math.abs(bullet.size - line.size) < 1 && readDates(line.text).rest) {
      bullet.text += " " + line.text;
      bullet.links = [...new Set([...bullet.links, ...line.links])];
    } else {
      const copy = { ...line };
      merged.push(copy);
      bullet = startsBullet ? copy : undefined;
    }
    previous = line;
  }
  return merged;
}

function addDetail(details: string[], text: string, line: ResumeLine, previous?: ResumeLine): void {
  const value = text.replace(bulletPattern, "").trim();
  if (!value) return;
  if (details.length && previous && !bulletPattern.test(text) &&
      !paragraphGap(previous, line) && (line.x > previous.x + 5 || bulletPattern.test(previous.text)) &&
      !sentenceStart.test(value)) {
    details[details.length - 1] += " " + value;
  } else {
    details.push(value);
  }
}

function splitEducationFields(text: string): string[] {
  return splitFields(text).flatMap((field) => {
    const parts = field.split(/,\s*/u);
    const school = parts.findIndex((part) => schoolPattern.test(part));
    const degree = parts.findIndex((part) => degreePattern.test(part));
    if (school < 0 || degree < 0 || school === degree) return [field];
    const boundary = Math.max(school, degree);
    return [parts.slice(0, boundary).join(", "), parts.slice(boundary).join(", ")];
  });
}

export function parseEducation(lines: ResumeLine[]): Profile["education"] {
  const entries: Profile["education"] = [];
  let entry: Profile["education"][number] = { details: [] };
  let previous: ResumeLine | undefined;
  const push = () => {
    if (entry.institution || entry.qualification || entry.dates || entry.details.length) {
      entry.details = uniqueText(entry.details);
      entries.push(entry);
      entry = { details: [] };
    }
  };

  for (const line of joinWrappedBullets(lines)) {
    const raw = line.text.replace(bulletPattern, "");
    const { dates, rest } = previous && bulletPattern.test(line.text) && sentenceStart.test(raw) ?
      { rest: raw, dates: undefined } : readDates(raw);
    const fields = splitEducationFields(rest);
    const qualification = fields.find((field) => /^(?:degree|qualification|program(?:me)?)\s*:/iu.test(field) ||
      degreePattern.test(field) && !/^\s*(?:gpa|cgpa)\b/iu.test(field) && !sentenceStart.test(field));
    const institution = fields.find((field) => field !== qualification &&
      (/^(?:institution|school|college|university)\s*:/iu.test(field) || schoolPattern.test(field) && !sentenceStart.test(field) ||
        /^[A-Z]{2,12}$/u.test(field) && !/^(?:GPA|CGPA|USA|UK)$/u.test(field)));
    const heading = likelyHeading(rest) || Boolean(institution || qualification);
    if ((qualification && entry.qualification) || (institution && entry.institution) ||
        (dates && entry.dates && heading) ||
        (previous && heading && paragraphGap(previous, line) && entry.details.length &&
          (qualification || institution))) push();
    if (dates && !entry.dates) entry.dates = dates;
    const extra = fields.filter((field) => field !== qualification && field !== institution);
    if (qualification) entry.qualification = qualification.replace(/^(?:degree|qualification|program(?:me)?)\s*:\s*/iu, "") || undefined;
    if (institution) entry.institution = institution.replace(/^(?:institution|school|college|university)\s*:\s*/iu, "") || undefined;
    for (const field of extra) addDetail(entry.details, field === rest && bulletPattern.test(line.text) ? line.text : field, line, previous);
    previous = line;
  }
  push();
  return entries;
}

function experienceFields(text: string): { title?: string; company?: string; extra: string[] } {
  const at = /^(.*?)\s+(?:at|@)\s+(.+)$/iu.exec(text);
  const fields = at && rolePattern.test(at[1]) ? [at[1], at[2]] : splitFields(text);
  const title = fields.find((field) => /^(?:role|position|job title|title)\s*:/iu.test(field) ||
    likelyHeading(field) && rolePattern.test(field) && !/^(?:company|employer|organization)\s*:/iu.test(field) &&
    !companyPattern.test(field));
  const company = at && title === at[1] ? at[2] :
    fields.find((field) => field !== title && (/^(?:company|employer|organization)\s*:/iu.test(field) ||
      likelyHeading(field) && companyPattern.test(field)));
  const other = fields.filter((field) => field !== title && field !== company);
  const pairedCompany = !company && title && fields.length === 2 && likelyHeading(other[0] ?? "") &&
    !/\b(?:remote|hybrid|onsite|on-site|full.time|part.time|contract)\b|,/iu.test(other[0]) ? other.shift() : undefined;
  return {
    title: title?.replace(/^(?:role|position|job title|title)\s*:\s*/iu, "").trim() || undefined,
    company: (company ?? pairedCompany)?.replace(/^(?:company|employer|organization)\s*:\s*/iu, "").trim() || undefined,
    extra: other,
  };
}

export function parseExperience(input: ResumeLine[]): Profile["experience"] {
  const lines = joinWrappedBullets(input);
  const entries: Profile["experience"] = [];
  let entry: Profile["experience"][number] = { details: [] };
  let previous: ResumeLine | undefined;
  const push = () => {
    if (entry.title || entry.company || entry.dates || entry.details.length) {
      entry.details = uniqueText(entry.details);
      entries.push(entry);
      entry = { details: [] };
    }
  };

  for (const [index, line] of lines.entries()) {
    const raw = line.text.replace(bulletPattern, "");
    const bullet = raw !== line.text;
    const roleInBullet = bullet && likelyHeading(raw) &&
      /^(?:role|position|title)\s*:|\s+(?:at|@|\|)\s+/iu.test(raw);
    const narrative = sentenceStart.test(raw) || (bullet && !roleInBullet);
    const { dates, rest } = narrative ? { rest: raw, dates: undefined } : readDates(raw);
    const { title, company, extra } = narrative ? { extra: [rest], title: undefined, company: undefined } : experienceFields(rest);
    if ((title && entry.title) || (company && entry.company) || (dates && entry.dates && (title || company)) ||
        (previous && (title || company) && entry.details.length && paragraphGap(previous, line))) push();
    if (title) entry.title = title;
    if (company) entry.company = company;
    if (dates && !entry.dates) entry.dates = dates;
    // Many resumes put a short employer name directly below a standalone role.
    const upcomingDate = readDates(lines[index + 1]?.text ?? "");
    if (!narrative && !title && !company && entry.title && !entry.company && !entry.details.length && previous &&
        !paragraphGap(previous, line) && extra.length === 1 && likelyHeading(extra[0]) &&
        (dates || upcomingDate.dates && !upcomingDate.rest) && /^(?:\p{Lu}|[0-9])/u.test(extra[0]) &&
        !/\b(?:remote|hybrid|onsite|on-site)\b|[,.:]/iu.test(extra[0])) {
      entry.company = extra.shift();
    }
    for (const field of extra) addDetail(entry.details, field === rest && bullet ? line.text : field, line, previous);
    previous = line;
  }
  push();
  return entries;
}

export function splitSkills(text: string): string[] {
  const value = text.replace(bulletPattern, "").replace(/^[\p{L}][\p{L} &/+.-]{1,35}:\s*/u, "");
  return value.split(/\s*(?:[,;|•·]|\s+\/\s+)\s*/u).map((skill) => skill.replace(bulletPattern, "").trim());
}

export function parseProjects(input: ResumeLine[]): Profile["projects"] {
  const lines = joinWrappedBullets(input);
  const entries: Profile["projects"] = [];
  let entry: Profile["projects"][number] | undefined;
  let previous: ResumeLine | undefined;
  let technologyLine: ResumeLine | undefined;
  for (const [index, line] of lines.entries()) {
    const raw = line.text.replace(bulletPattern, "");
    const text = removeVisibleUrls(raw).replace(/^[|·]\s*|\s*[|·]$/gu, "").trim();
    const named = /^(?:project(?: name)?)\s*:\s*(.+)$/iu.exec(text)?.[1];
    const projectText = named ?? text;
    const links = lineLinks(line);
    const isLink = !text || links.some((link) => link.label && text.replace(/:$/u, "") === link.label) ||
      /^(?:github|gitlab|live demo|demo|repository|repo|source code|live site|website|link|project link)\s*:?\s*$/iu.test(text);
    const tech = text.match(techLabel);
    const description = /^(?:description|overview|about)\s*:\s*(.+)$/iu.exec(text)?.[1];
    const inline = /^([^:|–—]{2,90})\s*(?::|\s[–—]\s)\s+(.+)$/u.exec(projectText);
    const title = inline?.[1].trim() ?? splitFields(projectText)[0];
    const gap = previous ? paragraphGap(previous, line) : false;
    const bullet = raw !== line.text;
    const looksLikeTitle = title && likelyHeading(title) && !/[,;:]|\.$/u.test(title) &&
      (/\p{Lu}/u.test(title[0]) || Boolean(inline));
    const styled = previous && line.size > previous.size + 0.7;
    const afterDescription = entry && (entry.descriptions.length || entry.technologies.length || entry.links.length);
    const shortTitle = title && title.split(" ").length <= 5 && title.split(" ").every((word) =>
      /^(?:\p{Lu}|\d)|^(?:of|the|for|and|in)$/u.test(word));
    const nextText = lines[index + 1]?.text ?? "";
    const nextIsProjectField = /^(?:description|overview)\s*:/iu.test(nextText) || techLabel.test(nextText);
    if (!isLink && !tech && !description && looksLikeTitle &&
        (!entry || named || inline || styled || (afterDescription && !bullet && gap) ||
          (afterDescription && shortTitle && (nextIsProjectField || !bullet && bulletPattern.test(nextText))))) {
      entry = { name: title, descriptions: [], technologies: [], links: [] };
      entries.push(entry);
      technologyLine = undefined;
      const remainder = inline?.[2] ?? splitFields(projectText).slice(1).join(", ");
      if (remainder) {
        const inlineTech = remainder.match(techLabel);
        if (inlineTech) entry.technologies.push(...splitSkills(remainder.slice(inlineTech[0].length)));
        else entry.descriptions.push(remainder);
      }
    } else if (entry && tech) {
      entry.technologies.push(...splitSkills(text.slice(tech[0].length)));
      technologyLine = line;
    } else if (entry && !isLink && text) {
      if (technologyLine && !gap && line.x > technologyLine.x + 5 && !bullet && !description && !sentenceStart.test(text)) {
        entry.technologies.push(...splitSkills(text));
      } else {
        addDetail(entry.descriptions, description ?? (bullet ? "• " + text : text), line, previous);
        technologyLine = undefined;
      }
    }
    if (entry) {
      for (const link of links) {
        if (!entry.links.some(({ url }) => url === link.url)) entry.links.push(link);
      }
    }
    previous = line;
  }
  return entries.map((project) => ({
    ...project, descriptions: uniqueText(project.descriptions), technologies: uniqueText(project.technologies),
  }));
}

export function parseList(lines: ResumeLine[]): string[] {
  const items: string[] = [];
  const merged = joinWrappedBullets(lines);
  for (const [index, line] of merged.entries()) {
    addDetail(items, line.text, line, merged[index - 1]);
  }
  return uniqueText(items);
}
