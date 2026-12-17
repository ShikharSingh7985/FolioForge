import { Github, Link2, Linkedin } from "lucide-react";
import type { ReactNode } from "react";
import { safeWebUrl } from "@folioforge/backend/profile";
import type { DateRange, Profile, ProfileLink } from "@folioforge/backend/profile";
import { ProjectArtwork } from "./ProjectArtwork";

interface Action {
  url: string;
  label: string;
  external?: boolean;
}

function webAction(link: ProfileLink): Action | undefined {
  const url = safeWebUrl(link.url);
  if (!url) return;
  return { url, label: link.label ?? new URL(url).hostname.replace(/^www\./u, ""), external: true };
}

function webActions(links: ProfileLink[]): Action[] {
  return links.flatMap((link) => {
    const action = webAction(link);
    return action ? [action] : [];
  });
}

function contactActions(contact: Profile["contact"]): Action[] {
  const links: ProfileLink[] = [];
  if (contact.linkedin) links.push({ label: "LinkedIn", url: contact.linkedin });
  if (contact.github) links.push({ label: "GitHub", url: contact.github });
  return webActions([...links, ...contact.links]);
}

function emailAction(email: string): Action {
  return { label: email, url: "mailto:" + encodeURIComponent(email).replace("%40", "@") };
}

function phoneAction(phone: string): Action {
  const extension = /\s*(?:x|ext\.?)\s*(\d+)$/iu.exec(phone);
  const number = (extension ? phone.slice(0, extension.index) : phone).replace(/[^\d+]/gu, "");
  return { label: phone, url: "tel:" + number + (extension ? ";ext=" + extension[1] : "") };
}

function ActionLink({ action, className, showIcon }: { action: Action; className?: string; showIcon?: boolean }) {
  const host = showIcon && action.external ? new URL(action.url).hostname.replace(/^www\./u, "") : "";
  const Icon = host === "github.com" ? Github : host === "linkedin.com" ? Linkedin : host ? Link2 : null;
  return (
    <a href={action.url} className={className} target={action.external ? "_blank" : undefined}
      rel={action.external ? "noopener noreferrer" : undefined}>
      {Icon && <Icon className="contact-icon" aria-hidden="true" size={14} />}
      {action.label}{action.external && <span className="action-arrow" aria-hidden="true"> ↗</span>}
    </a>
  );
}

function initials(name?: string) {
  return name?.split(/\s+/u).filter(Boolean).slice(0, 2).map((word) => Array.from(word)[0]).join("").toLocaleUpperCase();
}

function datesLabel(dates?: DateRange) {
  return dates && (dates.end ? dates.start + " – " + dates.end : dates.start);
}

function TextList({ values, className }: { values: string[]; className?: string }) {
  if (!values.length) return null;
  return <ul className={className ?? "entry-details"}>{values.map((value, index) => <li key={index}>{value}</li>)}</ul>;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section className="portfolio-section" id={id} aria-labelledby={id + "-title"}>
    <div className="section-heading"><h2 id={id + "-title"}>{title}</h2></div>
    {children}
  </section>;
}

function ProjectCopy({ descriptions }: { descriptions: string[] }) {
  if (descriptions.length > 1) return <TextList values={descriptions} className="project-copy entry-details" />;
  const [description] = descriptions;
  if (!description) return null;
  if (description.length <= 270) return <p className="project-copy">{description}</p>;
  const sentences = [...new Intl.Segmenter("en", { granularity: "sentence" }).segment(description)];
  if (sentences.length < 2) return <p className="project-copy">{description}</p>;
  const [first, ...rest] = sentences;
  return <>
    <p className="project-copy">{first.segment.trim()}</p>
    <details className="project-notes">
      <summary>Read project details</summary>
      <TextList values={rest.map(({ segment }) => segment.trim())} />
    </details>
  </>;
}

function Projects({ entries }: { entries: Profile["projects"] }) {
  return <Section id="projects" title="Projects">
    <div className={"project-grid" + (entries.length === 1 ? " single-project" : "")}>
      {entries.map((project, index) => {
        const links = webActions(project.links).map((action) => {
          const host = new URL(action.url).hostname.replace(/^www\./u, "");
          if (host === "github.com" && /^(?:github\.com|repository|repo|source code)$/iu.test(action.label)) {
            return { ...action, label: "GitHub" };
          }
          return /^demo$/iu.test(action.label) ? { ...action, label: "Live demo" } : action;
        });
        return <article className="project" key={index}>
          <ProjectArtwork project={project} index={index} />
          <div className="project-content">
            <h3>{project.name}</h3>
            <ProjectCopy descriptions={project.descriptions} />
            <TextList className="pills" values={project.technologies} />
            {links.length > 0 && <ul className="project-links">
              {links.map((action) => <li key={action.url}><ActionLink action={action} className="project-action" /></li>)}
            </ul>}
          </div>
        </article>;
      })}
    </div>
  </Section>;
}

function Roles({ title, entries }: { title: string; entries: Profile["experience"] }) {
  if (!entries.length) return null;
  return <div className="role-group">
    <h3 className="group-label">{title}</h3>
    <ul className="timeline">
      {entries.map((role, index) => <li key={index}>
        <article className="timeline-entry">
          {role.dates && <span className="entry-date">{datesLabel(role.dates)}</span>}
          <div className="role-description">
            {(role.title || role.company) && <h4>{role.title ?? role.company}</h4>}
            {role.title && role.company && <p className="entry-secondary">{role.company}</p>}
            <TextList values={role.details} />
          </div>
        </article>
      </li>)}
    </ul>
  </div>;
}

function Education({ entries }: { entries: Profile["education"] }) {
  return <Section id="education" title="Education">
    <div className="education-list">
      {entries.map((entry, index) => <article className="education-entry" key={index}>
        {entry.dates && <p className="entry-date">{datesLabel(entry.dates)}</p>}
        {(entry.qualification || entry.institution) && <h3>{entry.qualification ?? entry.institution}</h3>}
        {entry.qualification && entry.institution && <p className="entry-secondary">{entry.institution}</p>}
        <TextList values={entry.details} />
      </article>)}
    </div>
  </Section>;
}

function Skills({ skills }: { skills: Profile["skills"] }) {
  return <Section id="skills" title="Skills">
    <div className="skills-groups">
      {([
        ["Technical skills", skills.technical],
        ["Professional skills", skills.professional],
        ["Additional skills", skills.general],
      ] as const).map(([title, items]) => items.length > 0 && <div key={title}>
        <h3 className="group-label">{title}</h3>
        <TextList className="pills" values={items} />
      </div>)}
    </div>
  </Section>;
}

function Recognition({ groups }: { groups: { title: string; items: string[] }[] }) {
  return <Section id="recognition" title="Recognition">
    <div className="recognition-grid">
      {groups.map(({ title, items }, index) => <div key={index} className="recognition-group">
        <h3 className="group-label">{title}</h3>
        <TextList values={items} />
      </div>)}
    </div>
  </Section>;
}

function Contact({ contact, links }: { contact: Profile["contact"]; links: Action[] }) {
  return <section className="contact-panel" id="contact" aria-labelledby="contact-title">
    <div><h2 id="contact-title">Get in touch</h2>{contact.location && <p>{contact.location}</p>}</div>
    {(contact.email || contact.phone || links.length > 0) && <address className="contact-details">
      {contact.email && <ActionLink action={emailAction(contact.email)} />}
      {contact.phone && <ActionLink action={phoneAction(contact.phone)} />}
      {links.map((action) => <ActionLink action={action} key={action.url} showIcon />)}
    </address>}
  </section>;
}

const recognitionGroups = (profile: Profile) => ([
  { title: "Certifications", items: profile.certifications },
  { title: "Achievements", items: profile.achievements },
  { title: "Awards", items: profile.awards },
  ...(profile.recognition ?? []),
].filter(({ items }) => items.length > 0));

export function PortfolioDocument({ profile, css, motion }: {
  profile: Profile; css: string; motion: { script: string; hash: string };
}) {
  const { name, headline, summary, contact, projects, skills } = profile;
  const education = profile.education.filter((entry) => entry.qualification || entry.institution || entry.dates || entry.details.length);
  const hasRole = (entry: Profile["experience"][number]) => entry.title || entry.company || entry.dates || entry.details.length;
  const experience = profile.experience.filter(hasRole);
  const internships = profile.internships.filter(hasRole);
  const links = contactActions(contact);
  const groups = recognitionGroups(profile);
  const hasSkills = Object.values(skills).some((items) => items.length > 0);
  const hasExperience = experience.length > 0 || internships.length > 0;
  const hasContact = Boolean(contact.email || contact.phone || contact.location || links.length);
  const navigation = [
    { id: "about", label: "About", show: Boolean(summary) },
    { id: "projects", label: "Projects", show: Boolean(projects.length) },
    { id: "experience", label: "Experience", show: hasExperience },
    { id: "education", label: "Education", show: Boolean(education.length) },
    { id: "skills", label: "Skills", show: hasSkills },
    { id: "recognition", label: "Recognition", show: Boolean(groups.length) },
    { id: "contact", label: "Contact", show: hasContact },
  ].filter(({ show }) => show);
  const displayName = name ?? headline ?? "Professional portfolio";
  const longName = Array.from(displayName).length > 36;
  const title = name ? name + (headline ? " — " + headline : " — Portfolio") : displayName;
  const navLinks = () => navigation.map(({ id, label }) => <li key={id}><a href={"#" + id}>{label}</a></li>);

  return <html lang="en">
    <head>
      <meta charSet="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta httpEquiv="Content-Security-Policy" content={`default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'; script-src '${motion.hash}'`} />
      <meta name="referrer" content="no-referrer" />
      <meta name="theme-color" content="#09090b" />
      <meta name="description" content={(summary ?? title).slice(0, 160)} />
      <title>{title}</title>
      <style>{css}</style>
    </head>
    <body id="top">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="portfolio-nav">
        <div className="portfolio-progress" aria-hidden="true" />
        <div className="wrap nav-inner">
          <a className="portfolio-brand" href="#top">
            {name && <span className="monogram" aria-hidden="true">{initials(name)}</span>}
            <span>{name ?? "Portfolio"}</span>
          </a>
          {navigation.length > 0 && <>
            <nav className="desktop-nav" aria-label="Portfolio sections"><ul>{navLinks()}</ul></nav>
            <details className="mobile-nav">
              <summary>Menu <span className="menu-bars" aria-hidden="true"><i /><i /></span></summary>
              <nav aria-label="Portfolio sections"><ul>{navLinks()}</ul></nav>
            </details>
          </>}
        </div>
      </header>
      <main id="main">
        <header className="portfolio-hero">
          <div className="wrap hero-inner">
            <div className="portfolio-identity">
              {name && headline && <p className="professional-title">{headline}</p>}
              <h1 className={longName ? "long-name" : undefined}>{displayName}</h1>
              {summary && <section className="hero-about" id="about" aria-labelledby="about-title">
                <h2 id="about-title" className="visually-hidden">About me</h2><p>{summary}</p>
              </section>}
              {(contact.email || links.length > 0) && <div className="hero-actions">
                {contact.email && <ActionLink className="hero-primary" action={{ ...emailAction(contact.email), label: "Email me" }} />}
                {links.slice(0, contact.email ? 1 : 2).map((action) => <ActionLink key={action.url} className="hero-secondary" action={action} />)}
              </div>}
              {!contact.email && !links.length && contact.phone && <div className="hero-actions">
                <ActionLink className="hero-primary" action={phoneAction(contact.phone)} />
              </div>}
            </div>
            <div className="identity-art" aria-hidden="true">
              <span className="identity-ring" /><span className="identity-ring" />
              <span className="identity-node" /><span className="identity-node" />
              <span className="identity-tile">{initials(name)}</span>
            </div>
          </div>
        </header>
        <div className="wrap portfolio-body">
          {projects.length > 0 && <Projects entries={projects} />}
          {hasExperience && <Section id="experience" title="Experience">
            <Roles title="Work experience" entries={experience} />
            <Roles title="Internships" entries={internships} />
          </Section>}
          {(education.length > 0 || hasSkills) && <div className={"paired-sections" + (education.length && hasSkills ? " has-pair" : "")}>
            {education.length > 0 && <Education entries={education} />}
            {hasSkills && <Skills skills={skills} />}
          </div>}
          {groups.length > 0 && <Recognition groups={groups} />}
          {hasContact && <Contact contact={contact} links={links} />}
        </div>
      </main>
      <footer className="portfolio-footer">
        <div className="wrap"><span>{name ?? "Portfolio"}</span><a href="#top">Back to top <span aria-hidden="true">↑</span></a></div>
      </footer>
      <script id="portfolio-motion">{motion.script}</script>
    </body>
  </html>;
}
