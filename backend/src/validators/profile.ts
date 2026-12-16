import { z } from "zod";
import { safeWebUrl } from "../utils/links.ts";
export { safeWebUrl };

const text = z.string().trim().min(1);
const texts = z.array(text);
const webUrl = z.string().max(2048).refine((value) => safeWebUrl(value) === value);

export const linkSchema = z.strictObject({
  url: webUrl,
  label: text.optional(),
});

export const dateSchema = z.strictObject({
  start: text,
  end: text.optional(),
});

const education = z.strictObject({
  institution: text.optional(),
  qualification: text.optional(),
  dates: dateSchema.optional(),
  details: texts,
});

const experience = z.strictObject({
  title: text.optional(),
  company: text.optional(),
  dates: dateSchema.optional(),
  details: texts,
});

const project = z.strictObject({
  name: text,
  descriptions: texts,
  technologies: texts,
  links: z.array(linkSchema),
});

export const profileSchema = z.strictObject({
  name: text.optional(),
  headline: text.optional(),
  summary: text.optional(),
  contact: z.strictObject({
    email: z.email().optional(),
    phone: z.string().regex(/^\+?[\d(). -]+(?:\s*(?:x|ext\.?)\s*\d{1,6})?$/iu).optional(),
    location: text.optional(),
    linkedin: webUrl.optional(),
    github: webUrl.optional(),
    links: z.array(linkSchema),
  }),
  education: z.array(education),
  experience: z.array(experience),
  internships: z.array(experience),
  skills: z.strictObject({ technical: texts, professional: texts, general: texts }),
  projects: z.array(project),
  certifications: texts,
  achievements: texts,
  awards: texts,
  recognition: z.array(z.strictObject({ title: text, items: texts })).optional(),
});

export type Profile = z.infer<typeof profileSchema>;
export type ProfileLink = z.infer<typeof linkSchema>;
export type DateRange = z.infer<typeof dateSchema>;
