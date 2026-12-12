import "regenerator-runtime/runtime.js";

import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, rgb } from "pdf-lib";
import type { UserExportData, ExportSection } from "@/lib/data-export";

/**
 * Server-side PDF renderer for the personal data export.
 *
 * Uses pdf-lib with embedded Noto Sans fonts (OFL licensed, committed under
 * assets/fonts) so Unicode names — including Indic scripts — render correctly.
 * Text is split into Latin/Devanagari runs because the primary font has no
 * Indic glyphs and the Devanagari font has no Latin glyphs.
 */

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN = 50;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_H = 30;

const COLORS = {
  ink: rgb(0.07, 0.12, 0.2),
  muted: rgb(0.35, 0.42, 0.52),
  accent: rgb(0.05, 0.55, 0.6),
  line: rgb(0.85, 0.88, 0.92),
  band: rgb(0.94, 0.97, 0.98),
};

type Fonts = {
  regular: PDFFont;
  bold: PDFFont;
  devanagariRegular: PDFFont;
  devanagariBold: PDFFont;
};

// Font bytes are read once and cached; PDFFont instances are embedded per
// document because pdf-lib fonts cannot be shared across PDFDocument objects.
let fontBytesPromise: Promise<{ regular: Buffer; bold: Buffer; devanagariRegular: Buffer; devanagariBold: Buffer }> | null = null;

function fontBytes() {
  if (!fontBytesPromise) {
    fontBytesPromise = (async () => {
      const dir = path.join(process.cwd(), "assets", "fonts");
      const [regular, bold, devanagariRegular, devanagariBold] = await Promise.all([
        readFile(path.join(dir, "NotoSans-Regular.ttf")),
        readFile(path.join(dir, "NotoSans-Bold.ttf")),
        readFile(path.join(dir, "NotoSansDevanagari-Regular.ttf")),
        readFile(path.join(dir, "NotoSansDevanagari-Bold.ttf")),
      ]);
      return { regular, bold, devanagariRegular, devanagariBold };
    })();
  }
  return fontBytesPromise;
}

async function embedFonts(doc: PDFDocument): Promise<Fonts> {
  const bytes = await fontBytes();
  doc.registerFontkit(fontkit);
  const [regular, bold, devanagariRegular, devanagariBold] = await Promise.all([
    doc.embedFont(bytes.regular),
    doc.embedFont(bytes.bold),
    doc.embedFont(bytes.devanagariRegular),
    doc.embedFont(bytes.devanagariBold),
  ]);
  return { regular, bold, devanagariRegular, devanagariBold };
}

// ---------------------------------------------------------------------------
// Text model: split a string into runs that a given pair of fonts can render.
// ---------------------------------------------------------------------------

const DEVANAGARI_RANGES: Array<[number, number]> = [
  [0x0900, 0x097f], // Devanagari
  [0x200c, 0x200d], // ZWNJ / ZWJ
  [0xfe00, 0xfe0f], // variation selectors
];

function isDevanagariChar(cp: number): boolean {
  return DEVANAGARI_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
}

// Characters outside Latin/Greek/Cyrillic coverage and common punctuation are
// replaced so the PDF never contains .notdef boxes.
const EXTRA_ALLOWED = new Set([
  0x20ac, // €
  0x20b9, // ₹
  0x2122, // ™
  0x00a9, // ©
  0x00ae, // ®
  0x00b0, // °
  0x00b1, // ±
  0x00d7, // ×
  0x00f7, // ÷
  0x2022, // •
  0x2013, // –
  0x2014, // —
  0x2018, // '
  0x2019, // '
  0x201c, // "
  0x201d, // "
  0x2026, // …
  0x2192, // →
  0x2190, // ←
  0x2264, // ≤
  0x2265, // ≥
]);

function isLatinCovered(cp: number): boolean {
  return (
    cp <= 0x024f || // Basic Latin + Latin-1 + Latin Extended-A/B
    (cp >= 0x1e00 && cp <= 0x1eff) || // Latin Extended Additional
    (cp >= 0x0370 && cp <= 0x03ff) || // Greek
    (cp >= 0x0400 && cp <= 0x04ff) || // Cyrillic
    (cp >= 0x2000 && cp <= 0x206f) || // General Punctuation
    (cp >= 0x20a0 && cp <= 0x20cf) || // Currency symbols
    (cp >= 0x2100 && cp <= 0x214f) || // Letterlike symbols
    EXTRA_ALLOWED.has(cp)
  );
}

function sanitizeChar(cp: number): string {
  if (isDevanagariChar(cp) || isLatinCovered(cp)) return String.fromCodePoint(cp);
  // Keep tab/newline handled by caller; drop other unsupported glyphs.
  return "?";
}

export function sanitizePdfText(input: string): string {
  let out = "";
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === 0x0009 || cp === 0x000a || cp === 0x000d) {
      out += ch === "\t" ? "  " : " ";
      continue;
    }
    out += sanitizeChar(cp);
  }
  return out;
}

type TextRun = { text: string; devanagari: boolean };

function splitRuns(text: string): TextRun[] {
  const runs: TextRun[] = [];
  let current = "";
  let currentScript: boolean | null = null;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    const dev = isDevanagariChar(cp);
    if (currentScript === null || dev === currentScript) {
      current += ch;
      currentScript = dev;
    } else {
      runs.push({ text: current, devanagari: currentScript });
      current = ch;
      currentScript = dev;
    }
  }
  if (current) runs.push({ text: current, devanagari: currentScript ?? false });
  return runs;
}

function fontFor(fonts: Fonts, bold: boolean, devanagari: boolean): PDFFont {
  if (devanagari) return bold ? fonts.devanagariBold : fonts.devanagariRegular;
  return bold ? fonts.bold : fonts.regular;
}

function runWidth(fonts: Fonts, text: string, size: number, bold: boolean): number {
  let width = 0;
  for (const run of splitRuns(text)) {
    width += fontFor(fonts, bold, run.devanagari).widthOfTextAtSize(run.text, size);
  }
  return width;
}

function drawRichText(
  page: PDFPage,
  fonts: Fonts,
  text: string,
  x: number,
  y: number,
  size: number,
  bold: boolean,
  color = COLORS.ink,
) {
  let cursor = x;
  for (const run of splitRuns(text)) {
    const font = fontFor(fonts, bold, run.devanagari);
    page.drawText(run.text, { x: cursor, y, size, font, color });
    cursor += font.widthOfTextAtSize(run.text, size);
  }
}

function wrapText(fonts: Fonts, text: string, maxWidth: number, size: number, bold = false): string[] {
  const words = sanitizePdfText(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (runWidth(fonts, candidate, size, bold) <= maxWidth || !line) {
      if (!line && runWidth(fonts, word, size, bold) > maxWidth) {
        // Hard-break overlong words by characters.
        let chunk = "";
        for (const ch of word) {
          if (runWidth(fonts, chunk + ch, size, bold) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        line = chunk;
      } else {
        line = candidate;
      }
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

// ---------------------------------------------------------------------------
// Layout engine
// ---------------------------------------------------------------------------

class Report {
  private doc: PDFDocument;
  private fonts: Fonts;
  private pages: PDFPage[] = [];
  private y = 0;
  private toc: Array<{ title: string; page: number }> = [];
  private pendingToc = false;

  constructor(doc: PDFDocument, fonts: Fonts) {
    this.doc = doc;
    this.fonts = fonts;
  }

  newPage() {
    const page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.pages.push(page);
    this.y = PAGE_H - MARGIN - FOOTER_H;
    return page;
  }

  currentPage(): PDFPage {
    if (!this.pages.length) this.newPage();
    return this.pages[this.pages.length - 1];
  }

  private ensureSpace(height: number) {
    if (this.y - height < MARGIN) this.newPage();
  }

  startSection(title: string) {
    this.ensureSpace(90);
    this.toc.push({ title, page: this.pages.length }); // 1-based after cover offset handled at render
    this.y -= 6;
    const page = this.currentPage();
    page.drawRectangle({ x: MARGIN, y: this.y - 4, width: 26, height: 3, color: COLORS.accent });
    this.y -= 22;
    drawRichText(page, this.fonts, title, MARGIN, this.y, 15, true, COLORS.ink);
    this.y -= 10;
    page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: PAGE_W - MARGIN, y: this.y }, thickness: 0.7, color: COLORS.line });
    this.y -= 14;
  }

  paragraph(text: string, opts: { size?: number; muted?: boolean; gap?: number } = {}) {
    const size = opts.size ?? 9.5;
    const color = opts.muted ? COLORS.muted : COLORS.ink;
    for (const line of wrapText(this.fonts, text, CONTENT_W, size)) {
      this.ensureSpace(size + 4);
      drawRichText(this.currentPage(), this.fonts, line, MARGIN, this.y, size, false, color);
      this.y -= size + 3.5;
    }
    this.y -= opts.gap ?? 4;
  }

  heading(text: string, level: 2 | 3 = 2) {
    const size = level === 2 ? 12 : 10.5;
    for (const line of wrapText(this.fonts, text, CONTENT_W, size, true)) {
      this.ensureSpace(size * 1.8);
      this.y -= level === 2 ? 6 : 3;
      drawRichText(this.currentPage(), this.fonts, line, MARGIN, this.y, size, true, COLORS.ink);
      this.y -= size * 0.9;
    }
    this.y -= 4;
  }

  kv(label: string, value: string | null | undefined) {
    if (value === null || value === undefined || value === "") return;
    const labelText = `${label}: `;
    const labelW = runWidth(this.fonts, labelText, 9.5, true);
    const valueLines = wrapText(this.fonts, String(value), CONTENT_W - labelW, 9.5);
    this.ensureSpace(valueLines.length * 13 + 4);
    let first = true;
    for (const line of valueLines) {
      if (!first) this.ensureSpace(13);
      if (first) {
        drawRichText(this.currentPage(), this.fonts, labelText, MARGIN, this.y, 9.5, true, COLORS.muted);
      }
      drawRichText(this.currentPage(), this.fonts, line, MARGIN + labelW, this.y, 9.5, false, COLORS.ink);
      this.y -= 13;
      first = false;
    }
    this.y -= 2;
  }

  bullets(items: string[]) {
    for (const item of items) {
      const lines = wrapText(this.fonts, `•  ${item}`, CONTENT_W - 10, 9.5);
      for (const line of lines) {
        this.ensureSpace(13);
        drawRichText(this.currentPage(), this.fonts, line, MARGIN + 8, this.y, 9.5, false, COLORS.ink);
        this.y -= 13;
      }
    }
    this.y -= 4;
  }

  table(headers: string[], rows: string[][], colWidths?: number[]) {
    const widths = colWidths ?? headers.map(() => CONTENT_W / headers.length);
    const size = 8.5;
    const pad = 5;
    const cellH = (text: string, w: number) =>
      wrapText(this.fonts, text, Math.max(20, w - pad * 2), size).length * 11 + pad * 2;

    const drawHeader = (page: PDFPage, top: number) => {
      let x = MARGIN;
      const headerHeight = Math.max(...headers.map((hd, i) => wrapText(this.fonts, hd, widths[i] - pad * 2, size, true).length)) * 11 + pad * 2;
      page.drawRectangle({ x: MARGIN, y: top - headerHeight, width: CONTENT_W, height: headerHeight, color: COLORS.band });
      let cx = MARGIN;
      headers.forEach((hd, i) => {
        const lines = wrapText(this.fonts, hd, widths[i] - pad * 2, size, true);
        let ly = top - pad - size;
        for (const line of lines) {
          drawRichText(page, this.fonts, line, cx + pad, ly, size, true, COLORS.muted);
          ly -= 11;
        }
        cx += widths[i];
      });
      return headerHeight;
    };

    this.ensureSpace(30);
    let headerHeight = drawHeader(this.currentPage(), this.y);
    this.y -= headerHeight;

    rows.forEach((row, rowIndex) => {
      const heights = row.map((cell, i) => cellH(cell, widths[i]));
      const rowH = Math.max(...heights);
      if (this.y - rowH < MARGIN) {
        this.newPage();
        headerHeight = drawHeader(this.currentPage(), this.y);
        this.y -= headerHeight;
      }
      const page = this.currentPage();
      const top = this.y;
      let cx = MARGIN;
      row.forEach((cell, i) => {
        const lines = wrapText(this.fonts, cell, widths[i] - pad * 2, size);
        let ly = top - pad - size;
        for (const line of lines) {
          drawRichText(page, this.fonts, line, cx + pad, ly, size, false, COLORS.ink);
          ly -= 11;
        }
        cx += widths[i];
      });
      page.drawLine({ start: { x: MARGIN, y: top - rowH }, end: { x: PAGE_W - MARGIN, y: top - rowH }, thickness: 0.4, color: COLORS.line });
      this.y -= rowH;
      void rowIndex;
    });
    this.y -= 10;
  }

  emptyNote(text: string) {
    this.paragraph(text, { muted: true, gap: 8 });
  }

  finish(): { pages: PDFPage[]; toc: Array<{ title: string; page: number }> } {
    return { pages: this.pages, toc: this.toc };
  }
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

function fmtDate(value: unknown): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtDateTime(value: unknown): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function fmtScore(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? `${Math.round(n)}` : String(value);
}

function fmtList(value: unknown): string {
  if (!value) return "";
  if (Array.isArray(value)) return value.map((v) => String(v)).join(", ");
  return String(value);
}

function humanize(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  return String(value)
    .toLowerCase()
    .split("_")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function sectionOk<T>(s: ExportSection<T>): s is { status: "ok"; data: T } {
  return s.status === "ok";
}

function unavailableNote(report: Report, section: ExportSection<unknown>, label: string) {
  if (section.status === "unavailable") {
    report.emptyNote(`${label}: data unavailable for this export (${section.reason}).`);
  }
}

type Row = Record<string, any>;

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------

export async function renderPersonalDataExportPdf(data: UserExportData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await embedFonts(doc);
  const report = new Report(doc, fonts);

  const account = sectionOk(data.account) ? data.account.data : null;

  // ---- Cover page ----
  report.newPage();
  const cover = report.currentPage();
  cover.drawRectangle({ x: 0, y: PAGE_H - 140, width: PAGE_W, height: 140, color: COLORS.accent });
  drawRichText(cover, fonts, "CareerForge AI", MARGIN, PAGE_H - 70, 26, true, rgb(1, 1, 1));
  drawRichText(cover, fonts, "The Placement Tutor", MARGIN, PAGE_H - 95, 12, false, rgb(0.85, 0.95, 0.97));
  drawRichText(cover, fonts, "Personal Data Export", MARGIN, PAGE_H - 190, 20, true, COLORS.ink);
  report.kv("Export reference", data.exportId);
  report.kv("Generated at", fmtDateTime(data.generatedAt));
  report.kv("Account email", account?.email ?? "");
  report.paragraph(
    "This document contains the CareerForge AI data associated with your account at the time of export. " +
      "It is generated on demand for the authenticated account holder only and is not stored by CareerForge. " +
      "It never contains passwords, session tokens, or authentication secrets.",
    { muted: true, gap: 10 },
  );
  report.paragraph(
    "Privacy notice: this export may include personal, academic, assessment, and career-preparation data you provided or that was generated while using the service. Review it before sharing.",
    { muted: true },
  );

  // ---- Sections ----
  report.startSection("1. Account information");
  if (account) {
    report.kv("Name", account.name);
    report.kv("Email", account.email);
    report.kv("Email verified", account.emailVerified === null ? "Unknown" : account.emailVerified ? "Yes" : "No");
    report.kv("Account created", fmtDate(account.createdAt));
  } else {
    report.emptyNote("Account information was unavailable for this export.");
  }

  report.startSection("2. Student profile");
  if (sectionOk(data.profile) && data.profile.data) {
    const p = data.profile.data as Row;
    report.kv("College", p.college);
    report.kv("Degree", p.degree);
    report.kv("Branch", p.branch);
    report.kv("Graduation year", p.graduationYear != null ? String(p.graduationYear) : "");
    report.kv("CGPA", p.cgpa != null ? String(p.cgpa) : "");
    report.kv("Phone", p.phone);
    report.kv("Location", p.location);
    report.kv("Career goal", p.careerGoal);
    report.kv("Target domain", p.targetDomain);
    report.kv("Preferred domain", p.preferredDomain);
    report.kv("Preferred job type", p.preferredJobType);
    report.kv("Programming languages", p.programmingLanguages);
    report.kv("Frameworks", p.frameworks);
    report.kv("Databases", p.databases);
    report.kv("Tools", p.tools);
    report.kv("Certifications", p.certifications);
    report.kv("Projects", p.projects);
    report.kv("Experience", p.experience);
    report.kv("GitHub", p.github);
    report.kv("LinkedIn", p.linkedin);
    report.kv("Portfolio link", p.portfolio);
    report.kv("Target career", p.targetCareer ? `${p.targetCareer.title} (${p.targetCareer.domain})` : "");
    report.kv("Profile completion", p.profileCompletion != null ? `${p.profileCompletion}%` : "");
    report.kv("Profile created", fmtDate(p.createdAt));
    report.kv("Profile updated", fmtDateTime(p.updatedAt));
  } else {
    report.emptyNote("No student profile exists for this account yet.");
  }

  report.startSection("3. AI preferences");
  report.kv("Mentor tone", humanize(data.preferences.mentorTone));
  report.kv("Recommendation refresh preference", humanize(data.preferences.recommendationFrequency));
  report.kv(
    "Portfolio visibility",
    `${humanize(data.preferences.portfolioVisibility)} — when visibility is Public, the shareable link is available from the Portfolio module.`,
  );
  if (!data.preferences.writable) {
    report.paragraph(
      "These values are schema defaults: the settings columns have not been applied to the database yet, so no saved preference could be read.",
      { muted: true },
    );
  }

  report.startSection("4. Skill profile");
  {
    const declared = sectionOk(data.studentSkills) ? (data.studentSkills.data as Row[]) : [];
    if (declared.length) {
      report.table(
        ["Skill", "Category", "Declared level", "Years of experience", "Status"],
        declared.map((s) => [
          s.skill?.name ?? "",
          s.skill?.category ?? "",
          s.level && s.level !== "UNASSESSED" ? humanize(s.level) : "Declared (unassessed)",
          s.yearsOfExperience != null ? String(s.yearsOfExperience) : "",
          "Declared",
        ]),
        [140, 80, 110, 80, 80],
      );
      report.paragraph(
        "Declared skills are self-reported. 'Unassessed' means CareerForge has not measured a proficiency level — it does not indicate a beginner level.",
        { muted: true },
      );
    } else {
      unavailableNote(report, data.studentSkills, "Declared skills");
      if (sectionOk(data.studentSkills)) report.emptyNote("No skills declared yet.");
    }

    const perf = sectionOk(data.skillPerformance) ? (data.skillPerformance.data as Row[]) : [];
    if (perf.length) {
      report.heading("Assessed skill evidence", 3);
      report.table(
        ["Skill", "Questions", "Accuracy", "Classification", "Assessments", "Last assessed"],
        perf.map((s) => [
          s.skill?.name ?? "",
          `${s.attemptedQuestions ?? 0}/${s.totalQuestions ?? 0}`,
          s.accuracy != null ? `${fmtScore(s.accuracy)}%` : "",
          humanize(s.classification),
          String(s.assessmentCount ?? 1),
          fmtDate(s.lastAssessedAt),
        ]),
        [120, 70, 70, 100, 80, 90],
      );
    }
    const evidence = sectionOk(data.professionalEvidence) ? (data.professionalEvidence.data as Row[]) : [];
    if (evidence.length) {
      report.heading("Professional evidence", 3);
      report.table(
        ["Skill", "Source", "Evidence type", "Confidence", "Recorded"],
        evidence.slice(0, 100).map((e) => [
          e.skill?.name ?? "",
          humanize(e.source),
          humanize(e.evidenceType),
          humanize(e.confidence),
          fmtDate(e.createdAt),
        ]),
        [120, 80, 90, 80, 90],
      );
    }
  }

  report.startSection("5. CareerFit analysis");
  {
    const analyses = sectionOk(data.careerAnalyses) ? (data.careerAnalyses.data as Row[]) : [];
    if (analyses.length) {
      report.table(
        ["Career role", "Domain", "Match score", "Matched skills", "Missing skills", "Date"],
        analyses.slice(0, 50).map((a) => [
          a.careerRole?.title ?? "",
          a.careerRole?.domain ?? "",
          `${fmtScore(a.matchPercentage)}${a.scoringVersion ? " (evidence)" : " (declared)"}`,
          fmtList(a.matchedSkills),
          fmtList(a.missingSkills),
          fmtDate(a.createdAt),
        ]),
        [110, 80, 55, 110, 110, 70],
      );
      report.paragraph(
        "Evidence-scored analyses reflect the strongest verified evidence per observed role skill; earlier analyses measured declared-skill coverage. Scores from different analysis runs may not be directly comparable if the scoring methodology changed.",
        { muted: true },
      );
      const recs = sectionOk(data.careerRecommendations) ? (data.careerRecommendations.data as Row[]) : [];
      if (recs.length) {
        report.heading("Career recommendations", 3);
        report.table(
          ["Role", "Domain", "Match score", "Explanation", "Date"],
          recs.slice(0, 50).map((r) => [
            r.careerRole?.title ?? "",
            r.careerRole?.domain ?? "",
            fmtScore(r.matchScore),
            r.explanation ?? "",
            fmtDate(r.createdAt),
          ]),
          [110, 80, 55, 200, 70],
        );
      }
    } else {
      unavailableNote(report, data.careerAnalyses, "CareerFit analyses");
      if (sectionOk(data.careerAnalyses)) report.emptyNote("No career analyses have been run yet.");
    }
  }

  report.startSection("6. Skill gap analysis");
  {
    const gaps = sectionOk(data.skillGaps) ? (data.skillGaps.data as Row[]) : [];
    if (gaps.length) {
      report.table(
        ["Skill", "Role", "Current level", "Required level", "Priority", "Gap", "Date"],
        gaps.slice(0, 100).map((g) => [
          g.skill?.name ?? "",
          g.careerRole?.title ?? "",
          humanize(g.currentLevel),
          g.requiredScore != null || g.requiredLevel ? humanize(g.requiredLevel) : "Not verified",
          humanize(g.priority),
          humanize(g.gapLevel),
          fmtDate(g.createdAt),
        ]),
        [100, 100, 80, 90, 80, 70, 70],
      );
      report.paragraph(
        "Requirement levels are shown only where verified evidence supports them; 'Not verified' means no verified requirement level was recorded.",
        { muted: true },
      );
    } else {
      unavailableNote(report, data.skillGaps, "Skill gap analysis");
      if (sectionOk(data.skillGaps)) report.emptyNote("No skill gap analysis has been generated yet.");
    }
  }

  report.startSection("7. Resumes");
  {
    const resumes = sectionOk(data.resumes) ? (data.resumes.data as Row[]) : [];
    if (resumes.length) {
      resumes.forEach((r, i) => {
        report.heading(`${i + 1}. ${r.fileName ?? "Resume"}`, 3);
        report.kv("Type", `${r.fileType ?? ""} • ${fmtDate(r.createdAt)}`);
        report.kv("File size", r.fileSize != null ? `${Math.round(r.fileSize / 1024)} KB` : "");
        report.kv("Status", humanize(r.status));
        report.kv("Target career", r.targetCareer?.title ?? "");
        const a = r.analysis;
        if (a) {
          report.kv("ATS score", fmtScore(a.atsScore));
          report.kv("Section score", fmtScore(a.sectionScore));
          report.kv("Matched skills", fmtList(a.matchedSkills));
          report.kv("Missing skills", fmtList(a.missingSkills));
          report.kv("Detected skills", fmtList(a.detectedSkills));
          report.kv("Keywords", fmtList(a.keywords));
          report.kv("Education summary", a.educationSummary ?? "");
          report.kv("Experience summary", a.experienceSummary ?? "");
          report.kv("Project summary", a.projectSummary ?? "");
          if (Array.isArray(a.recommendations) && a.recommendations.length) {
            report.heading("Recommendations", 3);
            report.bullets(a.recommendations.map((x: unknown) => String(x)));
          }
        } else {
          report.paragraph("No analysis has been completed for this resume.", { muted: true });
        }
      });
    } else {
      unavailableNote(report, data.resumes, "Resumes");
      if (sectionOk(data.resumes)) report.emptyNote("No resumes have been uploaded.");
    }
  }

  report.startSection("8. Assessments and aptitude");
  {
    const apt = sectionOk(data.aptitudeAttempts) ? (data.aptitudeAttempts.data as Row[]) : [];
    if (apt.length) {
      report.heading("Aptitude attempts", 3);
      report.table(
        ["Category", "Difficulty", "Score", "Accuracy", "Correct", "Questions", "Time", "Date"],
        apt.map((a) => [
          humanize(a.category),
          humanize(a.difficulty),
          fmtScore(a.score),
          a.accuracy != null ? `${fmtScore(a.accuracy)}%` : "",
          String(a.correctAnswers ?? 0),
          String(a.totalQuestions ?? 0),
          a.timeTaken != null ? `${Math.round(a.timeTaken / 60)} min` : "",
          fmtDateTime(a.createdAt),
        ]),
        [90, 70, 45, 60, 50, 55, 55, 80],
      );
    } else if (sectionOk(data.aptitudeAttempts)) {
      report.emptyNote("No aptitude attempts recorded.");
    } else {
      unavailableNote(report, data.aptitudeAttempts, "Aptitude attempts");
    }

    const attempts = sectionOk(data.assessmentAttempts) ? (data.assessmentAttempts.data as Row[]) : [];
    if (attempts.length) {
      report.heading("Assessment attempts", 3);
      report.table(
        ["Assessment", "Category", "Difficulty", "Status", "Score", "Correct", "Incorrect", "Unanswered", "Completed"],
        attempts.slice(0, 50).map((a) => [
          a.assessment?.title ?? "",
          humanize(a.assessment?.category),
          humanize(a.assessment?.difficulty),
          humanize(a.status),
          a.percentage != null ? `${fmtScore(a.percentage)}%` : fmtScore(a.score),
          String(a.correctAnswers ?? 0),
          String(a.incorrectAnswers ?? 0),
          String(a.unanswered ?? 0),
          fmtDateTime(a.completedAt),
        ]),
        [110, 80, 70, 80, 50, 50, 55, 55, 80],
      );
    } else if (sectionOk(data.assessmentAttempts)) {
      report.emptyNote("No assessment attempts recorded.");
    } else {
      unavailableNote(report, data.assessmentAttempts, "Assessment attempts");
    }

    const interviews = sectionOk(data.interviewSessions) ? (data.interviewSessions.data as Row[]) : [];
    if (interviews.length) {
      report.heading("Interview sessions", 3);
      report.table(
        ["Type", "Difficulty", "Target role", "Score", "Technical", "HR", "Communication", "Status", "Completed"],
        interviews.slice(0, 50).map((s) => [
          humanize(s.interviewType),
          humanize(s.difficulty),
          s.targetRole ?? "",
          fmtScore(s.score),
          fmtScore(s.technicalScore),
          fmtScore(s.hrScore),
          fmtScore(s.communicationScore),
          humanize(s.status),
          fmtDateTime(s.completedAt),
        ]),
        [80, 65, 100, 45, 60, 45, 75, 70, 80],
      );
      const withAnswers = interviews.filter((s) => Array.isArray(s.answers) && s.answers.length);
      if (withAnswers.length) {
        report.paragraph("Per-question interview answers and feedback are included in the JSON export; this PDF summarizes session scores.", { muted: true });
      }
    } else if (sectionOk(data.interviewSessions)) {
      report.emptyNote("No interview sessions recorded.");
    } else {
      unavailableNote(report, data.interviewSessions, "Interview sessions");
    }
  }

  report.startSection("9. Learning roadmap");
  {
    const roadmaps = sectionOk(data.learningRoadmaps) ? (data.learningRoadmaps.data as Row[]) : [];
    if (roadmaps.length) {
      roadmaps.forEach((r, i) => {
        report.heading(`${i + 1}. ${r.title ?? "Roadmap"}`, 3);
        report.kv("Target career", r.careerRole?.title ?? "");
        report.kv("Status", humanize(r.status));
        report.kv("Progress", r.progress != null ? `${r.progress}%` : "");
        report.kv("Start", fmtDate(r.startDate));
        report.kv("Target date", fmtDate(r.targetDate));
        report.kv("Created", fmtDateTime(r.createdAt));
        if (r.description) report.paragraph(String(r.description), { muted: true });
        const tasks = Array.isArray(r.tasks) ? (r.tasks as Row[]) : [];
        if (tasks.length) {
          report.table(
            ["Task", "Category", "Difficulty", "Priority", "Status", "Due"],
            tasks.slice(0, 60).map((t) => [
              t.title ?? "",
              humanize(t.category),
              humanize(t.difficulty),
              humanize(t.priority),
              humanize(t.status),
              fmtDate(t.dueDate),
            ]),
            [180, 70, 70, 70, 80, 70],
          );
        }
      });
    } else {
      unavailableNote(report, data.learningRoadmaps, "Learning roadmaps");
      if (sectionOk(data.learningRoadmaps)) report.emptyNote("No learning roadmaps have been created.");
    }
  }

  report.startSection("10. Project recommendations");
  {
    const projects = sectionOk(data.projectRecommendations) ? (data.projectRecommendations.data as Row[]) : [];
    if (projects.length) {
      report.table(
        ["Project", "Domain", "Difficulty", "Relevance", "Status", "Skills", "Date"],
        projects.slice(0, 60).map((p) => [
          p.project?.title ?? "",
          p.project?.domain ?? "",
          humanize(p.project?.difficulty),
          fmtScore(p.relevanceScore),
          humanize(p.status),
          fmtList(p.skillsDemonstrated),
          fmtDate(p.createdAt),
        ]),
        [120, 80, 70, 55, 80, 110, 70],
      );
      const detailed = projects.filter((p) => p.reason || p.summary);
      if (detailed.length) {
        report.heading("Recommendation details", 3);
        detailed.slice(0, 30).forEach((p) => {
          report.paragraph(`• ${p.project?.title ?? "Project"}: ${p.reason ?? p.summary ?? ""}`, { size: 9 });
        });
      }
    } else {
      unavailableNote(report, data.projectRecommendations, "Project recommendations");
      if (sectionOk(data.projectRecommendations)) report.emptyNote("No project recommendations have been generated.");
    }
  }

  report.startSection("11. Readiness and career actions");
  {
    const readiness = sectionOk(data.readinessScores) ? (data.readinessScores.data as Row[]) : [];
    if (readiness.length) {
      const latest = readiness[0];
      report.heading("Latest readiness snapshot", 3);
      report.kv("Overall", fmtScore(latest.overallScore));
      report.kv("Career", fmtScore(latest.careerScore));
      report.kv("Skills", fmtScore(latest.skillScore));
      report.kv("Resume", fmtScore(latest.resumeScore));
      report.kv("Aptitude", fmtScore(latest.aptitudeScore));
      report.kv("Interview", fmtScore(latest.interviewScore));
      report.kv("Projects", fmtScore(latest.projectScore));
      report.kv("Roadmap progress", `${latest.roadmapProgress ?? 0}%`);
      report.kv("GitHub", fmtScore(latest.githubScore));
      report.kv("LinkedIn", fmtScore(latest.linkedinScore));
      report.kv("Date", fmtDateTime(latest.createdAt));
      if (readiness.length > 1) {
        report.heading("Score history", 3);
        report.table(
          ["Overall", "Career", "Skills", "Resume", "Aptitude", "Interview", "Projects", "Date"],
          readiness.slice(1, 26).map((r) => [
            fmtScore(r.overallScore),
            fmtScore(r.careerScore),
            fmtScore(r.skillScore),
            fmtScore(r.resumeScore),
            fmtScore(r.aptitudeScore),
            fmtScore(r.interviewScore),
            fmtScore(r.projectScore),
            fmtDateTime(r.createdAt),
          ]),
          [55, 55, 55, 55, 60, 60, 55, 90],
        );
      }
    } else if (sectionOk(data.readinessScores)) {
      report.emptyNote("No readiness scores have been calculated.");
    } else {
      unavailableNote(report, data.readinessScores, "Readiness scores");
    }

    const actions = sectionOk(data.careerActions) ? (data.careerActions.data as Row[]) : [];
    if (actions.length) {
      report.heading("Career action plan", 3);
      report.table(
        ["Action", "Category", "Priority", "Status", "Est. minutes", "Created"],
        actions.slice(0, 60).map((a) => [
          a.title ?? "",
          humanize(a.category),
          humanize(a.priority),
          a.completed ? "Completed" : "Open",
          a.estimatedMinutes != null ? String(a.estimatedMinutes) : "",
          fmtDate(a.createdAt),
        ]),
        [200, 80, 70, 70, 70, 80],
      );
    }
  }

  report.startSection("12. Portfolio projects and job applications");
  {
    const projects = sectionOk(data.portfolioProjects) ? (data.portfolioProjects.data as Row[]) : [];
    if (projects.length) {
      report.heading("Portfolio projects", 3);
      report.table(
        ["Project", "Status", "Featured", "Technologies", "Created"],
        projects.slice(0, 60).map((p) => [
          p.title ?? "",
          humanize(p.status),
          p.featured ? "Yes" : "No",
          Array.isArray(p.technologies) ? (p.technologies as string[]).slice(0, 6).join(", ") : "",
          fmtDate(p.createdAt),
        ]),
        [170, 80, 60, 150, 90],
      );
      const detailed = projects.filter((p) => p.description || p.problemStatement || p.outcomes?.length);
      if (detailed.length) {
        report.heading("Project details", 3);
        detailed.slice(0, 20).forEach((p) => {
          report.paragraph(`• ${p.title ?? "Project"}: ${p.description ?? p.problemStatement ?? ""}`, { size: 9 });
        });
      }
    } else if (sectionOk(data.portfolioProjects)) {
      report.emptyNote("No portfolio projects have been added yet.");
    } else {
      unavailableNote(report, data.portfolioProjects, "Portfolio projects");
    }

    const applications = sectionOk(data.opportunityApplications) ? (data.opportunityApplications.data as Row[]) : [];
    if (applications.length) {
      report.heading("Job applications tracker", 3);
      report.table(
        ["Opportunity", "Company", "Stage", "Applied", "Deadline", "Updated"],
        applications.slice(0, 100).map((a) => [
          a.jobListing?.title ?? "",
          a.jobListing?.company ?? "",
          humanize(a.stage),
          fmtDate(a.appliedAt),
          fmtDate(a.deadline),
          fmtDate(a.updatedAt),
        ]),
        [170, 130, 90, 80, 80, 80],
      );
      const noted = applications.filter((a) => a.notes);
      if (noted.length) {
        report.heading("Application notes", 3);
        noted.slice(0, 30).forEach((a) => {
          report.paragraph(`• ${a.jobListing?.title ?? "Opportunity"}: ${String(a.notes).slice(0, 300)}`, { size: 9 });
        });
      }
    } else if (sectionOk(data.opportunityApplications)) {
      report.emptyNote("No job opportunities are being tracked.");
    } else {
      unavailableNote(report, data.opportunityApplications, "Job applications");
    }
  }

  report.startSection("13. Connected accounts and external profiles");
  {
    const gh = sectionOk(data.github) ? (data.github.data as Row | null) : null;
    if (gh) {
      report.heading("GitHub", 3);
      report.kv("Username", gh.username);
      report.kv("Last synced", fmtDateTime(gh.lastSyncedAt));
      report.kv("Active", gh.isActive ? "Yes" : "No");
      const repos = Array.isArray(gh.repositories) ? (gh.repositories as Row[]) : [];
      if (repos.length) {
        report.table(
          ["Repository", "Language", "Stars", "Public", "Last push"],
          repos.slice(0, 40).map((r) => [
            r.fullName ?? r.name ?? "",
            r.primaryLanguage ?? "",
            String(r.stars ?? 0),
            r.isPublic ? "Yes" : "No",
            fmtDate(r.pushedAt),
          ]),
          [160, 80, 50, 50, 90],
        );
      }
      const evidence = Array.isArray(gh.skillEvidence) ? (gh.skillEvidence as Row[]) : [];
      if (evidence.length) {
        report.heading("GitHub skill evidence", 3);
        report.table(
          ["Skill", "Confidence", "Evidence count", "Last analyzed"],
          evidence.map((e) => [
            e.skill?.name ?? "",
            humanize(e.confidence),
            String(e.evidenceCount ?? 0),
            fmtDate(e.lastAnalyzedAt),
          ]),
          [140, 90, 100, 100],
        );
      }
    } else {
      unavailableNote(report, data.github, "GitHub connection");
      if (sectionOk(data.github) && data.github.data === null) report.emptyNote("No GitHub account is connected.");
    }

    const li = sectionOk(data.linkedin) ? (data.linkedin.data as Row | null) : null;
    if (li) {
      report.heading("LinkedIn", 3);
      report.kv("Name", li.name);
      report.kv("Headline", li.headline);
      report.kv("Location", li.location);
      report.kv("Profile URL", li.profileUrl ?? "");
      report.kv("Last synced", fmtDateTime(li.lastSyncedAt));
      const skills = Array.isArray(li.skills) ? (li.skills as Row[]) : [];
      if (skills.length) {
        report.table(
          ["Skill", "Proficiency", "Endorsements"],
          skills.slice(0, 60).map((s) => [s.skill?.name ?? "", humanize(s.proficiency), String(s.endorsements ?? 0)]),
          [160, 120, 100],
        );
      }
      const exp = Array.isArray(li.experience) ? (li.experience as Row[]) : [];
      if (exp.length) {
        report.heading("Experience", 3);
        report.table(
          ["Title", "Company", "Location", "Period"],
          exp.map((e) => [
            e.title ?? "",
            e.company ?? "",
            e.location ?? "",
            `${fmtDate(e.startDate)} – ${e.isCurrent ? "Present" : fmtDate(e.endDate)}`,
          ]),
          [140, 140, 100, 110],
        );
      }
      const edu = Array.isArray(li.education) ? (li.education as Row[]) : [];
      if (edu.length) {
        report.heading("Education", 3);
        report.table(
          ["Institution", "Degree", "Field", "Period"],
          edu.map((e) => [
            e.institution ?? "",
            e.degree ?? "",
            e.field ?? "",
            `${fmtDate(e.startDate)} – ${fmtDate(e.endDate)}`,
          ]),
          [180, 120, 120, 110],
        );
      }
    } else {
      unavailableNote(report, data.linkedin, "LinkedIn profile");
      if (sectionOk(data.linkedin) && data.linkedin.data === null) report.emptyNote("No LinkedIn profile is connected.");
    }
  }

  report.startSection("14. Export notes");
  report.paragraph(`Export reference: ${data.exportId}`, { size: 9 });
  report.paragraph(`Generated: ${fmtDateTime(data.generatedAt)}`, { size: 9 });
  report.paragraph(
    "This document represents the data available in your CareerForge AI account at export time. Data is exported on demand and is not permanently stored by the service.",
    { size: 9 },
  );
  report.paragraph(
    "Coverage limitations: only data stored in your account is included. Mentor conversation transcripts are summarized by count in this PDF format; very long histories may be truncated. Resume files themselves are not embedded.",
    { size: 9 },
  );
  if (data.unavailableSections.length) {
    report.paragraph(
      `Sections that could not be read during this export: ${data.unavailableSections.join(", ")}. This usually means the corresponding database schema has not been fully migrated yet.`,
      { size: 9 },
    );
  }
  report.paragraph(
    "Scoring notes: career match percentages, ATS scores, readiness scores, and skill classifications reflect the methodology in use when each record was created and may not be comparable across methodology changes. 'Unassessed' skills have no measured proficiency level.",
    { size: 9, muted: true },
  );

  const { pages, toc } = report.finish();

  // ---- Table of contents (inserted after cover when the report is long) ----
  const totalPagesEstimate = pages.length;
  if (totalPagesEstimate >= 4 && toc.length > 4) {
    const tocPage = doc.insertPage(1, [PAGE_W, PAGE_H]);
    let ty = PAGE_H - MARGIN - FOOTER_H;
    drawRichText(tocPage, fonts, "Contents", MARGIN, ty, 18, true, COLORS.ink);
    ty -= 30;
    toc.forEach((entry) => {
      const title = entry.title.length > 70 ? `${entry.title.slice(0, 67)}…` : entry.title;
      drawRichText(tocPage, fonts, title, MARGIN + 10, ty, 10, false, COLORS.ink);
      const pageNum = String(entry.page + 1); // +1 for cover page
      const w = fonts.regular.widthOfTextAtSize(pageNum, 10);
      drawRichText(tocPage, fonts, pageNum, PAGE_W - MARGIN - w, ty, 10, false, COLORS.muted);
      ty -= 20;
      if (ty < MARGIN) return;
    });
  }

  // ---- Header/footer on every page ----
  const allPages = doc.getPages();
  allPages.forEach((page, index) => {
    const isCover = index === 0;
    page.drawLine({
      start: { x: MARGIN, y: PAGE_H - MARGIN + 8 },
      end: { x: PAGE_W - MARGIN, y: PAGE_H - MARGIN + 8 },
      thickness: 0.7,
      color: COLORS.line,
    });
    if (!isCover) {
      drawRichText(page, fonts, "CareerForge AI — Personal Data Export", MARGIN, PAGE_H - MARGIN - 4, 7.5, false, COLORS.muted);
      const label = `Page ${index + 1} of ${allPages.length}`;
      const w = fonts.regular.widthOfTextAtSize(label, 7.5);
      drawRichText(page, fonts, label, PAGE_W - MARGIN - w, PAGE_H - MARGIN - 4, 7.5, false, COLORS.muted);
    }
    const footerLabel = isCover ? data.exportId : `${data.exportId} • Generated ${fmtDate(data.generatedAt)}`;
    const fw = fonts.regular.widthOfTextAtSize(footerLabel, 7);
    drawRichText(page, fonts, footerLabel, PAGE_W - MARGIN - fw, MARGIN - 18, 7, false, COLORS.muted);
    drawRichText(page, fonts, "Personal data export — handle as private", MARGIN, MARGIN - 18, 7, false, COLORS.muted);
  });

  return doc.save();
}
