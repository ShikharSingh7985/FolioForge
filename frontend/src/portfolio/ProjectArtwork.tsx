import type { Profile } from "@folioforge/backend/profile";

type Project = Profile["projects"][number];

function projectMotif(project: Project, index: number) {
  const subject = [project.name, ...project.technologies, ...project.descriptions].join(" ");
  if (/\b(?:map|maps|transit|route|routing|location|geospatial|geographic)\b/iu.test(subject)) return "route";
  if (/\b(?:analytics|metrics|report(?:s|ing)?|dashboard|charts?|statistics|analysis)\b/iu.test(subject)) return "chart";
  if (/\b(?:interface|web|website|app|design|figma|react|ui)\b/iu.test(subject)) return "layers";
  return index % 2 === 0 ? "orbit" : "layers";
}

export function ProjectArtwork({ project, index }: { project: Project; index: number }) {
  return (
    <div className="project-art" data-motif={projectMotif(project, index)} aria-hidden="true">
      <div className="project-shapes"><i /><i /><i /><i /><i /><i /></div>
    </div>
  );
}
