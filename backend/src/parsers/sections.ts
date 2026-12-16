type Section = "summary" | "contact" | "education" | "experience" | "internships" | "skills" |
  "technical" | "professional" | "projects" | "certifications" | "achievements" | "awards" | "combinedAwards" | "other";

const aliases: Record<Section, string[]> = {
  summary: ["about", "about me", "career objective", "career profile", "career summary", "executive summary",
    "objective", "personal statement", "practice profile", "profile", "professional profile", "professional summary",
    "summary", "summary of qualifications"],
  contact: ["contact", "contact details", "contact information", "links", "professional links", "personal details"],
  education: ["academic background", "academic qualifications", "academic history", "academic profile", "academics",
    "education", "education and training", "educational background", "qualifications"],
  experience: ["employment", "employment history", "engineering experience", "experience", "professional background",
    "professional experience", "professional practice", "relevant experience", "work experience", "work history",
    "career history", "work experience and internships"],
  internships: ["internship", "internships", "internship experience", "industrial training"],
  skills: ["competencies", "core competencies", "core skills", "key skills", "skills", "skills and expertise"],
  technical: ["computer skills", "hard skills", "technical expertise", "technical skills", "technologies", "tools and technologies"],
  professional: ["interpersonal skills", "professional skills", "soft skills", "transferable skills"],
  projects: ["academic projects", "featured projects", "key projects", "personal projects", "portfolio projects",
    "projects", "projects and research", "selected projects", "selected work", "technical projects"],
  certifications: ["certificates", "certifications", "certifications and licenses", "courses and certifications", "licenses",
    "licenses and certifications", "licensure", "licensure and credentials", "professional certifications", "training and certifications"],
  achievements: ["academic achievements", "achievements", "accomplishments", "key achievements", "professional achievements",
    "selected accomplishments"],
  awards: ["awards", "awards and honors", "honors", "honors and awards", "honours", "honours and awards", "recognition"],
  combinedAwards: ["achievements and awards", "awards and achievements", "certifications and achievements", "certifications and awards"],
  other: ["activities", "additional information", "co curricular activities", "declaration", "extracurricular activities", "hobbies",
    "interests", "languages", "membership", "memberships", "publications", "references", "references available upon request", "research interests",
    "responsibilities", "volunteering", "volunteer experience", "volunteer work"],
};

const byAlias = new Map(Object.entries(aliases).flatMap(([section, names]) =>
  names.map((name) => [name, section as Section] as const)));

export function getHeading(text: string): { section: Section; title: string; inline: string } | undefined {
  const delimiter = /:|\s[|–—-]\s/u.exec(text);
  const title = delimiter ? text.slice(0, delimiter.index).trim() : text;
  const name = title.toLowerCase()
    .replace(/^\d{1,2}[.)]\s*/u, "")
    .replace(/&/gu, " and ")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/gu, " ").trim();
  const section = byAlias.get(name);
  if (section) return { section, title, inline: delimiter ? text.slice(delimiter.index + delimiter[0].length).trim() : "" };
}

export type { Section };
