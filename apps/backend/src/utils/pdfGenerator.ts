import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import fs from 'fs';
import path from 'path';

interface CoverLetterPdfOptions {
  body: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  candidateLocation: string;
  portfolioUrl: string;
  linkedinUrl: string;
  githubUrl: string;
  company: string;
  role: string;
  outputPath: string;
}

export async function generateCoverLetterPdf(options: CoverLetterPdfOptions): Promise<void> {
  const {
    body, candidateName, candidateEmail, candidatePhone,
    candidateLocation, portfolioUrl, linkedinUrl, githubUrl, company, role, outputPath,
  } = options;

  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const boldFont = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const italicFont = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginLeft = 65;
  const marginRight = 65;
  const marginTop = 60;
  const marginBottom = 60;
  const contentWidth = pageWidth - marginLeft - marginRight;
  const bodyFontSize = 11;
  const lineHeight = 16;
  const paragraphSpacing = 12;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - marginTop;

  const black = rgb(0.1, 0.1, 0.1);
  const darkGray = rgb(0.3, 0.3, 0.3);
  const medGray = rgb(0.5, 0.5, 0.5);
  const lineColor = rgb(0.3, 0.3, 0.3);

  // --- Helper: draw centered text ---
  function drawCentered(text: string, yPos: number, fontSize: number, usedFont = font, color = black) {
    const textWidth = usedFont.widthOfTextAtSize(text, fontSize);
    const x = (pageWidth - textWidth) / 2;
    page.drawText(text, { x, y: yPos, size: fontSize, font: usedFont, color });
  }

  // --- Helper: draw left-aligned text ---
  function drawLeft(text: string, yPos: number, fontSize: number, usedFont = font, color = black) {
    page.drawText(text, { x: marginLeft, y: yPos, size: fontSize, font: usedFont, color });
  }

  // --- Helper: wrap text into lines ---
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

  // --- Helper: check page space ---
  function ensureSpace(needed: number) {
    if (y - needed < marginBottom) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - marginTop;
    }
  }

  // ============================================================
  // HEADER — Centered name, contact info, horizontal line
  // ============================================================

  // Name — large, bold, centered
  drawCentered(candidateName.toUpperCase(), y, 16, boldFont, black);
  y -= 20;

  // Contact line — centered
  const contactParts = [candidateEmail, candidatePhone, candidateLocation].filter(Boolean);
  if (contactParts.length > 0) {
    drawCentered(contactParts.join('  |  '), y, 9, font, darkGray);
    y -= 14;
  }

  // Links line — centered
  const linkParts = [portfolioUrl, linkedinUrl, githubUrl].filter(Boolean);
  if (linkParts.length > 0) {
    drawCentered(linkParts.join('  |  '), y, 8, italicFont, medGray);
    y -= 14;
  }

  // Horizontal line
  page.drawLine({
    start: { x: marginLeft, y },
    end: { x: pageWidth - marginRight, y },
    thickness: 1,
    color: lineColor,
  });
  y -= 24;

  // ============================================================
  // DATE
  // ============================================================
  const date = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
  drawLeft(date, y, 10, font, darkGray);
  y -= 20;

  // ============================================================
  // RE: LINE
  // ============================================================
  drawLeft(`Re: ${role}`, y, 11, boldFont, black);
  y -= 20;

  // ============================================================
  // SALUTATION
  // ============================================================
  drawLeft(`Dear ${company} Hiring Team,`, y, bodyFontSize, font, black);
  y -= lineHeight + 6;

  // ============================================================
  // BODY — justified paragraphs
  // ============================================================
  const paragraphs = body.split(/\n\n+/).filter((p) => p.trim());

  for (const paragraph of paragraphs) {
    // Clean up internal newlines within a paragraph
    const cleanParagraph = paragraph.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
    const lines = wrapText(cleanParagraph, bodyFontSize, contentWidth);

    for (const line of lines) {
      ensureSpace(lineHeight);
      drawLeft(line, y, bodyFontSize, font, black);
      y -= lineHeight;
    }
    y -= paragraphSpacing;
  }

  // ============================================================
  // CLOSING
  // ============================================================
  y -= 6;
  ensureSpace(60);
  drawLeft('Sincerely,', y, bodyFontSize, font, black);
  y -= lineHeight + 4;
  drawLeft(candidateName, y, bodyFontSize, boldFont, black);

  // ============================================================
  // SAVE
  // ============================================================
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(outputPath, pdfBytes);
}
