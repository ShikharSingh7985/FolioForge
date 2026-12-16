"""Regenerate synthetic audit PDFs with ReportLab. Run with Python 3."""

from pathlib import Path
from textwrap import wrap

from PIL import Image, ImageDraw
from reportlab import __file__ as reportlab_file
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parent
FONTS = Path(reportlab_file).parent / "fonts"
pdfmetrics.registerFont(TTFont("FixtureSans", str(FONTS / "Vera.ttf")))
pdfmetrics.registerFont(TTFont("FixtureBold", str(FONTS / "VeraBd.ttf")))


def pdf(name):
    document = canvas.Canvas(str(ROOT / f"{name}.pdf"), pagesize=(612, 792), invariant=True)
    document.setAuthor("FolioForge synthetic fixtures")
    document.setTitle("Synthetic audit resume")
    return document


def text(document, y, value, x=48, size=10, bold=False, url=None):
    font = "FixtureBold" if bold else "FixtureSans"
    document.setFont(font, size)
    document.drawString(x, y, value)
    if url:
        width = document.stringWidth(value, font, size)
        document.linkURL(url, (x, y - 2, x + width, y + size))


def rows(document, y, *values, x=48):
    for index, value in enumerate(values):
        text(document, y - 15 * index, value, x=x)


def heading(document, y, value):
    text(document, y, value, size=12, bold=True)


def student():
    c = pdf("student-projects")
    text(c, 749, "Mira Rao", size=24, bold=True)
    text(c, 723, "Software Engineering Student", size=12)
    rows(c, 705, "mira@example.org | +91 90000 12345 | Pune, India", "GitHub:github.com/mira-fixture")
    heading(c, 652, "EDUCATION AND TRAINING")
    rows(c, 635, "Bachelor of Computer Science, Example Lakeside University", "2022 – 2026")
    heading(c, 581, "SELECTED WORK")
    rows(c, 562, "1. Campus Route Planner",
         "Description: Mapped step-free paths for a campus accessibility project.",
         "Technologies: Python, Leaflet",
         "2. Study Room Scheduler",
         "Description: Built a booking interface for reserving library rooms.",
         "Technologies: React, SQLite")
    text(c, 472, "Repository", url="https://github.com/mira-fixture/scheduler")
    heading(c, 438, "TECHNICAL SKILLS")
    text(c, 420, "Python, React, SQLite, python")
    heading(c, 382, "INTERESTS")
    text(c, 365, "Gardening")
    c.save()


def clinical():
    c = pdf("clinical-operations")
    text(c, 747, "Élodie D’Arcy-León", size=23, bold=True)
    text(c, 724, "Occupational Therapist", size=12)
    text(c, 707, "Montréal, Québec")
    text(c, 691, "Email", url="mailto:elodie@example.org")
    text(c, 691, "Telephone", x=107, url="tel:+1-514-555-0137;ext=42")
    text(c, 691, "LinkedIn", x=217, url="https://www.linkedin.com/in/elodie-fixture")
    heading(c, 657, "PRACTICE PROFILE")
    text(c, 638, "Supports rehabilitation and coordinates care planning in community clinics.")
    heading(c, 607, "PROFESSIONAL PRACTICE")
    rows(c, 588, "Occupational Therapist | North Quay Rehabilitation", "Feb 2019 – Present",
         "• Coordinated discharge planning with")
    text(c, 543, "community clinics during follow-up.", x=62)
    text(c, 528, "• Reviewed care plans with clients and families.")
    heading(c, 493, "EDUCATION")
    rows(c, 474, "Master of Occupational Therapy, North Shore University", "2016 – 2018")
    heading(c, 422, "PROFESSIONAL SKILLS")
    text(c, 403, "Care planning, Interdisciplinary collaboration, Client education")
    heading(c, 366, "LICENSURE & CREDENTIALS")
    text(c, 347, "Occupational Therapy Practice Certificate")
    heading(c, 312, "SELECTED ACCOMPLISHMENTS")
    text(c, 293, "Developed a checklist for follow-up appointments.")
    heading(c, 257, "REFERENCES AVAILABLE UPON REQUEST")
    c.save()


def long_profile():
    c = pdf("long-profile")
    name = "Alexandria-Marguerite von Alderwood-Sutherland de la Valmont"
    text(c, 746, name, size=15, bold=True)
    text(c, 724, "Cloud Systems Engineer", size=13)
    text(c, 706, "alexandria@example.org | +1 202 555 0177")
    heading(c, 674, "PROFESSIONAL SUMMARY")
    text(c, 655, "Builds tools for inspecting service health and documenting incident handoffs.")
    heading(c, 618, "WORK EXPERIENCE")
    rows(c, 598, "Cloud Systems Engineer | Mar 2021 – Present | Blue Harbor",
         "• Maintained service dashboards and release checks.",
         "• Documented maintenance windows and runbooks for platform operators.",
         "• Prepared operational summaries for recurring infrastructure reviews.",
         "• Wrote guidance for monitoring internal services and responding to alerts.")
    text(c, 22, "Page 1 of 2", x=492)
    c.showPage()
    text(c, 746, name, size=13, bold=True)
    heading(c, 715, "WORK EXPERIENCE")
    text(c, 697, "• Coordinated handoffs between engineering and support teams.")
    rows(c, 663, "Staff Software Engineer | Cedar Atlas", "Aug 2018 – Feb 2021",
         "• Reviewed release automation and documented the deployment process.")
    heading(c, 599, "TECHNICAL SKILLS")
    rows(c, 579, "TypeScript, JavaScript, Python, Go, PostgreSQL, Redis, Kafka",
         "Docker, Kubernetes, Terraform, Linux, Grafana, Prometheus",
         "Git, GitHub Actions, OpenTelemetry, REST APIs, PYTHON")
    heading(c, 516, "PROJECTS")
    text(c, 498, "Scheduling Observatory", size=11, bold=True)
    description = (
        "Built a dashboard for teams to inspect delayed background jobs, understand which dependencies were involved, "
        "and review supporting logs before rerunning individual tasks. The dashboard groups events by source and time, "
        "keeps related status updates together, and includes an accessible summary for each job. Wrote setup guidance, "
        "documented the status definitions, and added integration checks for the data processing pipeline."
    )
    first, *other = wrap(description, 91)
    text(c, 479, "• " + first)
    rows(c, 464, *other, x=62)
    text(c, 379, "Technologies: TypeScript, PostgreSQL, Grafana")
    text(c, 345, "Fallback Planner", size=11, bold=True)
    rows(c, 327, "• Created a worksheet for recording post-release follow-up tasks.", "Tools: Python")
    text(c, 22, "Page 2 of 2", x=492)
    c.save()


def display_safety():
    c = pdf("display-safety")
    text(c, 744, "Casey Example", size=23, bold=True)
    text(c, 716, "Software Engineer")
    text(c, 696, "Portfolio", url="https://portfolio.example.org/release.")
    text(c, 681, "Scheme sample one", url="javascript:void(0)")
    text(c, 666, "Scheme sample two", url="data:text/plain,format-example")
    heading(c, 627, "SUMMARY")
    text(c, 607, "Documented the literal tokens <div> and <sample-marker> and the comparison a < b & b > c.")
    c.save()


def compact_sidebar():
    c = pdf("compact-sidebar")
    text(c, 747, "Devon Kim", size=23, bold=True)
    text(c, 721, "Bookkeeper", size=12)
    heading(c, 685, "EXPERIENCE")
    text(c, 685, "CONTACT", x=405, size=12, bold=True)
    text(c, 663, "Bookkeeper | Bright Field")
    text(c, 663, "devon@example.org", x=405)
    rows(c, 647, "2020 – Present", "• Processed monthly accounts payable reports.")
    c.save()


def high_resolution_scan():
    c = pdf("high-resolution-scan")
    image = Image.new("L", (2200, 2100), color=255)
    ImageDraw.Draw(image).text((80, 90), "SYNTHETIC SCANNED RESUME", fill=0)
    c.drawImage(ImageReader(image), 48, 200, width=500, height=477)
    c.save()


if __name__ == "__main__":
    student()
    clinical()
    long_profile()
    display_safety()
    compact_sidebar()
    high_resolution_scan()
