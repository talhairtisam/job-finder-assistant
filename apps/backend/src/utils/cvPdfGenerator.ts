import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'fs';
import path from 'path';

interface OptimizedCvPdfOptions {
  cvText: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  candidateLocation: string;
  linkedinUrl: string;
  portfolioUrl: string;
  githubUrl: string;
  outputPath: string;
}

export async function generateOptimizedCvPdf(options: OptimizedCvPdfOptions): Promise<void> {
  const {
    cvText, candidateName, candidateEmail, candidatePhone,
    candidateLocation, linkedinUrl, portfolioUrl, githubUrl, outputPath,
  } = options;

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginLeft = 50;
  const marginRight = 50;
  const marginTop = 50;
  const marginBottom = 50;
  const contentWidth = pageWidth - marginLeft - marginRight;
  const bodyFontSize = 9.5;
  const lineHeight = 13;
  const sectionSpacing = 10;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  const black = rgb(0.1, 0.1, 0.1);
  const darkGray = rgb(0.3, 0.3, 0.3);
  const medGray = rgb(0.5, 0.5, 0.5);
  const lineColor = rgb(0.2, 0.2, 0.2);

  function drawCentered(text: string, yPos: number, fontSize: number, usedFont = font, color = black) {
    const textWidth = usedFont.widthOfTextAtSize(text, fontSize);
    const x = (pageWidth - textWidth) / 2;
    page.drawText(text, { x, y: yPos, size: fontSize, font: usedFont, color });
  }

  function drawLeft(text: string, yPos: number, fontSize: number, usedFont = font, color = black, indent = 0) {
    page.drawText(text, { x: marginLeft + indent, y: yPos, size: fontSize, font: usedFont, color });
  }

  function drawRight(text: string, yPos: number, fontSize: number, usedFont = font, color = black) {
    const textWidth = usedFont.widthOfTextAtSize(text, fontSize);
    page.drawText(text, { x: pageWidth - marginRight - textWidth, y: yPos, size: fontSize, font: usedFont, color });
  }

  function drawLeftRight(leftText: string, rightText: string, yPos: number, fontSize: number, leftFont = font, rightFont = font, leftColor = black, rightColor = darkGray) {
    drawLeft(leftText, yPos, fontSize, leftFont, leftColor);
    drawRight(rightText, yPos, fontSize, rightFont, rightColor);
  }

  function drawLine(yPos: number) {
    page.drawLine({
      start: { x: marginLeft, y: yPos },
      end: { x: pageWidth - marginRight, y: yPos },
      thickness: 0.8,
      color: lineColor,
    });
  }

  function wrapText(text: string, fontSize: number, maxW: number, usedFont = font): string[] {
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const width = usedFont.widthOfTextAtSize(testLine, fontSize);
      if (width > maxW && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
    return lines;
  }

  function ensureSpace(needed: number) {
    if (y - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - marginTop;
    }
  }

  // ============================================================
  // HEADER — drawn once by the generator
  // ============================================================
  drawCentered(candidateName.toUpperCase(), y, 16, boldFont, black);
  y -= 18;

  const contactParts = [candidateEmail, candidatePhone, candidateLocation].filter(Boolean);
  if (contactParts.length > 0) {
    drawCentered(contactParts.join('  |  '), y, 8.5, font, darkGray);
    y -= 12;
  }

  const linkParts = [portfolioUrl, linkedinUrl, githubUrl].filter(Boolean);
  if (linkParts.length > 0) {
    drawCentered(linkParts.join('  |  '), y, 7.5, font, medGray);
    y -= 12;
  }

  drawLine(y);
  y -= 14;

  // ============================================================
  // STRIP duplicate header lines from the AI-generated CV text
  // The AI often repeats name, title, contact info at the top.
  // We skip lines until we hit the first real section header.
  // ============================================================
  const rawLines = cvText.split('\n');
  const nameLower = candidateName.toLowerCase();
  const emailLower = (candidateEmail || '').toLowerCase();
  const phoneParts = (candidatePhone || '').replace(/[^\d]/g, '');

  function isHeaderLine(line: string): boolean {
    const l = line.toLowerCase().trim();
    if (!l) return true; // blank lines at the top
    if (l.includes(nameLower)) return true;
    if (emailLower && l.includes(emailLower)) return true;
    if (phoneParts.length >= 6 && l.replace(/[^\d]/g, '').includes(phoneParts)) return true;
    if (l.includes('linkedin') || l.includes('github.com') || l.includes('portfolio') || l.includes('vercel.app')) return true;
    // Title lines like "Software Quality Assurance Engineer — QA Automation (Cypress)"
    if (/^(software|senior|junior|lead|staff|principal|qa |sqa )/i.test(l) && l.length < 100) return true;
    return false;
  }

  // Find where actual content starts (first section header or after header block)
  let startIdx = 0;
  for (let i = 0; i < Math.min(rawLines.length, 10); i++) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) { startIdx = i + 1; continue; }
    if (isHeaderLine(trimmed)) { startIdx = i + 1; continue; }
    // If we hit a real section header, start here
    if (isSectionHeader(trimmed)) { startIdx = i; break; }
    // Non-header, non-section line — content starts
    break;
  }

  const lines = rawLines.slice(startIdx);

  // ============================================================
  // BODY — Render CV content
  // ============================================================
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      y -= 4;
      continue;
    }

    const isBullet = line.startsWith('–') || line.startsWith('-') || line.startsWith('•') || line.startsWith('*');
    const isSkillCategory = isSkillCategoryLine(line);
    const isHeader = isSectionHeader(line);
    const isProjectTitle = !isHeader && isProjectTitleLine(line);
    const isSubHeader = !isHeader && !isSkillCategory && !isProjectTitle && isJobTitleLine(line, lines[i + 1]?.trim());

    if (isHeader) {
      y -= sectionSpacing;
      // Clean the header text: remove colons, normalize
      const headerText = line.replace(/:$/, '').toUpperCase();
      ensureSpace(lineHeight + 4);
      drawLeft(headerText, y, 10, boldFont, black);
      y -= 3;
      drawLine(y);
      y -= lineHeight;
    } else if (isSkillCategory) {
      // "Testing: Manual Testing, Functional Testing, ..." or "TestingManual Testing, ..."
      // Render as: bold category label, then normal items on same/wrapped lines
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const category = line.substring(0, colonIdx).trim();
        const items = line.substring(colonIdx + 1).trim();
        const fullLine = `${category}: ${items}`;
        const wrapped = wrapText(fullLine, bodyFontSize, contentWidth);
        for (const wl of wrapped) {
          ensureSpace(lineHeight);
          // Draw the category part bold, rest normal
          if (wl.startsWith(category)) {
            const catText = category + ':';
            const catWidth = boldFont.widthOfTextAtSize(catText, bodyFontSize);
            drawLeft(catText, y, bodyFontSize, boldFont, black);
            const rest = wl.substring(category.length + 1).trim();
            if (rest) {
              drawLeft(rest, y, bodyFontSize, font, black, catWidth + 4);
            }
          } else {
            drawLeft(wl, y, bodyFontSize, font, black);
          }
          y -= lineHeight;
        }
      } else {
        // No colon, just render as bold line
        const wrapped = wrapText(line, bodyFontSize, contentWidth);
        for (const wl of wrapped) {
          ensureSpace(lineHeight);
          drawLeft(wl, y, bodyFontSize, boldFont, black);
          y -= lineHeight;
        }
      }
    } else if (isProjectTitle) {
      ensureSpace(lineHeight * 2);
      const pipeIdx = line.indexOf(' | ');
      if (pipeIdx > 0) {
        // "Project Name | Company" format
        const projectName = line.substring(0, pipeIdx).trim();
        const companyName = line.substring(pipeIdx + 3).trim();
        drawLeftRight(projectName, companyName, y, bodyFontSize, font, font, black, darkGray);
      } else {
        // Fallback: company concatenated after closing paren e.g. "(Healthcare)BugVerse"
        const concatMatch = line.match(/^(.+\))\s*([A-Z][a-zA-Z\s]+)$/);
        if (concatMatch) {
          drawLeftRight(concatMatch[1].trim(), concatMatch[2].trim(), y, bodyFontSize, font, font, black, darkGray);
        } else {
          drawLeft(line, y, bodyFontSize, font, black);
        }
      }
      y -= lineHeight;
    } else if (isSubHeader) {
      ensureSpace(lineHeight * 2);
      drawLeft(line, y, bodyFontSize, boldFont, black);
      y -= lineHeight;
    } else if (isBullet) {
      const bulletText = line.replace(/^[–\-•*]\s*/, '');
      const wrapped = wrapText(bulletText, bodyFontSize, contentWidth - 20);
      for (let j = 0; j < wrapped.length; j++) {
        ensureSpace(lineHeight);
        if (j === 0) {
          drawLeft('–', y, bodyFontSize, font, black, 8);
          drawLeft(wrapped[j], y, bodyFontSize, font, black, 20);
        } else {
          drawLeft(wrapped[j], y, bodyFontSize, font, black, 20);
        }
        y -= lineHeight;
      }
    } else {
      const wrapped = wrapText(line, bodyFontSize, contentWidth);
      for (const wl of wrapped) {
        ensureSpace(lineHeight);
        drawLeft(wl, y, bodyFontSize, font, black);
        y -= lineHeight;
      }
    }
  }

  // ============================================================
  // SAVE
  // ============================================================
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(outputPath, pdfBytes);
}

// Only match real section headers, NOT skill category lines
function isSectionHeader(line: string): boolean {
  const trimmed = line.trim();

  // Must not contain a colon followed by substantial content (that's a skill category)
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx < trimmed.length - 5) {
    return false;
  }

  // Known section header names (exact or near-exact match)
  const sectionNames = [
    'summary', 'experience', 'work experience', 'professional experience',
    'education', 'certifications', 'projects', 'selected projects',
    'technical skills', 'skills', 'key skills', 'core competencies',
    'awards', 'languages', 'interests', 'additional information',
    'publications', 'volunteer', 'references',
  ];

  const lower = trimmed.toLowerCase().replace(/:$/, '');
  if (sectionNames.includes(lower)) return true;

  // All-caps line that is short and doesn't contain colons or long text
  if (trimmed === trimmed.toUpperCase() && trimmed.length > 3 && trimmed.length < 40
      && !/\d{4}/.test(trimmed) && !trimmed.includes(':') && /^[A-Z\s/&]+$/.test(trimmed)) {
    return true;
  }

  return false;
}

// Skill category lines like "Testing: Manual Testing, Functional Testing, ..."
// or "Automation    Cypress, JavaScript, Selenium WebDriver"
function isSkillCategoryLine(line: string): boolean {
  const trimmed = line.trim();
  // Pattern: "Category: items, items, items" where category is 1-3 words
  if (/^[A-Za-z/\s&]{3,30}:\s*.{10,}/.test(trimmed)) {
    const category = trimmed.substring(0, trimmed.indexOf(':')).trim().toLowerCase();
    const skillCategories = [
      'testing', 'automation', 'api', 'api / web', 'tools', 'practices',
      'languages', 'frameworks', 'databases', 'cloud', 'methodologies',
      'platforms', 'software', 'programming', 'other',
    ];
    if (skillCategories.some(sc => category.includes(sc))) return true;
  }
  // Pattern: "CategoryName    items, items" (tab-separated from original CV)
  if (/^[A-Za-z/\s&]{3,25}\s{2,}[A-Z]/.test(trimmed)) {
    return true;
  }
  return false;
}

// Project title lines: "Project Name | Company" or "Project Name (Company)"
// These appear under SELECTED PROJECTS section
function isProjectTitleLine(line: string): boolean {
  const trimmed = line.trim();

  // "Other Projects:" line — render as bold label
  if (/^other projects\s*:/i.test(trimmed)) return false; // handled separately

  // Pattern: "Project Name | Company" with pipe separator
  if (/ \| /.test(trimmed) && !trimmed.startsWith('–') && !trimmed.startsWith('-') && !trimmed.startsWith('•')) {
    return true;
  }

  // Fallback: detect company name concatenated at end without separator
  // e.g., "RIS / LAB — Radiology Information System (Healthcare)BugVerse"
  // This pattern: closing paren immediately followed by a capital letter
  if (/\)[A-Z][a-zA-Z]/.test(trimmed) && trimmed.length > 20 && !trimmed.startsWith('–')) {
    return true;
  }

  return false;
}

function isJobTitleLine(line: string, nextLine?: string): boolean {
  const trimmed = line.trim();
  // Must have a date range pattern like "Oct 2025 – Present" or "2021 – 2023" or "Dec 2021 – Mar 2023"
  const hasDateRange = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\s*[–\-]\s*(Present|\w+\s+\d{4})/i.test(trimmed)
    || /\b\d{4}\s*[–\-]\s*(Present|\d{4})/i.test(trimmed);
  if (hasDateRange) return true;

  // Job title with company: "SQA Engineer — BugVerse" pattern (has em-dash or double dash separator)
  const hasTitleCompany = /^[A-Z][a-zA-Z\s]+(—|--|–)\s*[A-Z]/.test(trimmed) && trimmed.length < 80;
  if (hasTitleCompany && nextLine && /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4})\b/.test(nextLine)) {
    return true;
  }

  return false;
}
