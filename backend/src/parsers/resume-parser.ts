import type { ProcessingWarning, ResumeLine, ResumePage } from "../types/resume.ts";
import { HttpError } from "../utils/http-error.ts";
import { uniqueText } from "../utils/text.ts";
import { profileSchema } from "../validators/profile.ts";
import type { Profile } from "../validators/profile.ts";
import { parseContact, parseIdentity } from "./contact.ts";
import { parseEducation, parseExperience, parseList, parseProjects, splitSkills } from "./entries.ts";
import { getHeading } from "./sections.ts";
import type { Section } from "./sections.ts";

interface Block {
  section: Section;
  title: string;
  lines: ResumeLine[];
}

function partition(pages: ResumePage[]): { header: ResumeLine[]; blocks: Block[] } {
  const header: ResumeLine[] = [];
  const blocks: Block[] = [];
  const active: Partial<Record<ResumeLine["column"], Block>> = {};
  const openingLines = new Set<string>();
  for (const page of pages) {
    const openingPage = page.number === pages[0].number;
    for (const line of page.lines) {
      const heading = getHeading(line.text);
      const last = active[line.column];
      // Some inline labels name a field inside the current section.
      if (last && heading && line.text.includes(":") &&
          (last.section === "projects" && /^(?:technologies|tools (?:and|&) technologies|links)\s*:/iu.test(line.text) ||
           ["skills", "technical"].includes(last.section) && /^languages\s*:\s*\S/iu.test(line.text))) {
        last.lines.push(line);
        continue;
      }
      if (heading) {
        const repeated = !openingPage && line.y < page.height * 0.16 && last?.section === heading.section;
        const block = repeated ? last : { section: heading.section, title: heading.title, lines: [] };
        if (!repeated) blocks.push(block);
        active[line.column] = block;
        if (heading.inline) block.lines.push({ ...line, text: heading.inline });
        continue;
      }
      if (!openingPage && line.y < page.height * 0.2 && openingLines.has(line.text.toLowerCase())) continue;
      const block = active[line.column];
      if (block) block.lines.push(line);
      else if (openingPage && line.y < page.height * 0.33 && header.length < 24) {
        header.push(line);
        openingLines.add(line.text.toLowerCase());
      }
    }
  }
  return { header, blocks };
}

const softSkill = /\b(?:adaptability|attention to detail|coaching|communication|conflict resolution|collaboration|critical thinking|customer service|decision making|empathy|facilitation|interpersonal|leadership|mentoring|negotiation|organizational|prioriti[sz]ation|problem[ -]solving|project management|public speaking|stakeholder management|team(?:work| building)|time management|writing)\b/iu;
const technicalSkill = /^(?:c(?:\+\+|#)?|r|go|html5?|css3?|sql|no[- ]?sql|aws|gcp|rest(?:ful)?(?: apis?)?|linux|unix|excel|git|github|vim|jira|figma|photoshop|illustrator|matlab|rust|java|javascript|typescript|python|ruby|perl|php|scala|swift|kotlin|dart|flutter|react(?: native|js|\.js)?|vue(?:\.js)?|angular|node(?:\.js)?|express(?:\.js)?|next\.js|nuxt(?:\.js)?|django|flask|fastapi|spring(?: boot)?|rails|laravel|svelte|bootstrap|tailwind(?: css)?|docker|kubernetes|terraform|jenkins|redis|mongodb|postgres(?:ql)?|mysql|sqlite|pandas|numpy|tensorflow|pytorch|vitest|jest|power bi|tableau|snowflake|dbt|spark|airflow|bigquery|azure|firebase|graphql|ci\/cd|devops|machine learning|data analysis|data visualization|statistics|autocad|solidworks)$/iu;
const technicalCategory = /^(?:programming(?: languages)?|frameworks?(?: and libraries)?|databases?|testing|platforms?|libraries|frontend|backend|cloud|devops|data tools|tools(?: and technologies)?)\s*:/iu;
const softCategory = /^(?:interpersonal|professional|soft skills|people skills)\s*:/iu;

function parseSkills(blocks: Block[]): Profile["skills"] {
  const skills: Profile["skills"] = { technical: [], professional: [], general: [] };
  for (const block of blocks) {
    for (const line of block.lines) {
      for (const part of line.text.split(/\s*\|\s*/u)) {
        for (const skill of splitSkills(part)) {
          if (!skill) continue;
          if (block.section === "technical" || technicalCategory.test(part)) skills.technical.push(skill);
          else if (block.section === "professional" || softCategory.test(part) || softSkill.test(skill)) skills.professional.push(skill);
          else if (technicalSkill.test(skill)) skills.technical.push(skill);
          else skills.general.push(skill);
        }
      }
    }
  }
  const technical = uniqueText(skills.technical);
  const professional = uniqueText(skills.professional);
  const categorized = new Set([...technical, ...professional].map((skill) => skill.toLowerCase()));
  return { technical, professional, general: uniqueText(skills.general).filter((skill) => !categorized.has(skill.toLowerCase())) };
}

export function parseResume(pages: ResumePage[], warnings: ProcessingWarning[]) {
  const { header, blocks } = partition(pages);
  const sections = (...types: Section[]) => blocks.filter(({ section }) => types.includes(section));
  const linesIn = (...types: Section[]) => sections(...types).flatMap((block) => block.lines);
  const contact = parseContact(header, linesIn("contact"));
  const identity = parseIdentity(header, contact.location);
  const roles = sections("experience", "internships").flatMap((block) =>
    parseExperience(block.lines).map((role) => ({
      role, internship: block.section === "internships" || /\bintern(?:ship)?\b/iu.test(role.title ?? ""),
    })));
  const isCertificate = (item: string) => /\b(?:certification|certificate|certified|credential|licen[cs]e)\b/iu.test(item);
  const isAward = (item: string) => /\b(?:award(?:ed)?|honou?rs?|medal|prize|winner|finalist|dean['’]s list)\b/iu.test(item);
  const certifications = parseList(linesIn("certifications"));
  const awards = parseList(linesIn("awards"));
  const recognition: NonNullable<Profile["recognition"]> = [];
  for (const { title, lines } of sections("combinedAwards")) {
    const items: string[] = [];
    for (const item of parseList(lines)) {
      if (isCertificate(item)) certifications.push(item);
      else if (isAward(item)) awards.push(item);
      else items.push(item);
    }
    if (items.length) recognition.push({ title, items });
  }
  const profile: Profile = {
    ...identity,
    summary: linesIn("summary").map(({ text }) => text).join(" ").trim() || undefined,
    contact,
    education: sections("education").flatMap(({ lines }) => parseEducation(lines)),
    experience: roles.filter(({ internship }) => !internship).map(({ role }) => role),
    internships: roles.filter(({ internship }) => internship).map(({ role }) => role),
    skills: parseSkills(sections("skills", "technical", "professional")),
    projects: sections("projects").flatMap(({ lines }) => parseProjects(lines)),
    certifications: uniqueText(certifications),
    achievements: parseList(linesIn("achievements")),
    awards: uniqueText(awards),
    recognition: recognition.length ? recognition : undefined,
  };
  if (!profile.name && !profile.headline && !profile.summary &&
      ![profile.education, profile.experience, profile.internships, profile.projects, profile.certifications,
        profile.achievements, profile.awards, recognition, ...Object.values(profile.skills)].some((entries) => entries.length)) {
    throw new HttpError(422, "UNRECOGNIZED_RESUME", "No resume sections could be identified. Upload a text-based resume with recognizable headings such as Education, Experience, or Skills.");
  }
  if (!profile.name) warnings.push({
    code: "NAME_NOT_IDENTIFIED",
    message: "A full name could not be identified confidently and was omitted.",
  });
  const result = profileSchema.safeParse(profile);
  if (!result.success) throw new HttpError(422, "INVALID_PROFILE", "The extracted resume data could not be structured reliably.");
  return { profile: result.data, warnings };
}
