import { PrismaClient } from '@prisma/client';
import { generateJSON, generateContent } from './gemini.service.js';
import { generateOptimizedCvPdf } from '../utils/cvPdfGenerator.js';
import path from 'path';
import { env } from '../config/env.js';

const prisma = new PrismaClient();

interface AtsResult {
  score: number;
  scoreKeywordMatch: number;
  scoreExperience: number;
  scoreEducation: number;
  scoreFormat: number;
  scoreActionVerbs: number;
  keywordGaps: string[];
  suggestions: string[];
  bulletRewrites: { original: string; rewritten: string; reason: string }[];
}

// Step 1: Analyze only — no CV generation
export async function analyzeAts(
  jobId: number,
  userId: number,
  cvId?: number
): Promise<AtsResult & { id: number }> {
  const job = await prisma.job.findFirst({ where: { id: jobId, userId } });
  if (!job) throw new Error('Job not found');

  let cv;
  if (cvId) {
    cv = await prisma.cv.findFirst({ where: { id: cvId, userId } });
  } else {
    cv = await prisma.cv.findFirst({ where: { userId, isActive: true } });
  }

  if (!cv || !cv.extractedText) {
    throw new Error('No CV with extracted text found. Please upload a CV first.');
  }

  const systemInstruction = `You are an expert ATS (Applicant Tracking System) optimization consultant.
You analyze resumes/CVs against job descriptions and provide actionable optimization advice.
Always return valid JSON matching the exact schema requested. Do not include any control characters or newlines within JSON string values — use spaces instead.`;

  const prompt = `Analyze the following CV against the job description. Return a JSON object with EXACTLY this structure:

{
  "score": <integer 0-100, weighted total>,
  "scoreKeywordMatch": <integer 0-100>,
  "scoreExperience": <integer 0-100>,
  "scoreEducation": <integer 0-100>,
  "scoreFormat": <integer 0-100>,
  "scoreActionVerbs": <integer 0-100>,
  "keywordGaps": ["missing keyword 1", "missing keyword 2"],
  "suggestions": ["actionable suggestion 1", "actionable suggestion 2"],
  "bulletRewrites": [
    {
      "original": "original bullet from CV",
      "rewritten": "ATS-optimized version",
      "reason": "why this improves ATS score"
    }
  ]
}

SCORING CRITERIA (score each 0-100, then compute weighted total):
- Keyword match (40%): Required skills/technologies from JD found in CV → scoreKeywordMatch
- Experience relevance (25%): Work experience alignment with job requirements → scoreExperience
- Education/certifications (15%): Required qualifications match → scoreEducation
- Format/structure (10%): ATS-friendly formatting → scoreFormat
- Action verbs & quantification (10%): Measurable achievements → scoreActionVerbs

The total "score" MUST equal: round((scoreKeywordMatch * 0.4) + (scoreExperience * 0.25) + (scoreEducation * 0.15) + (scoreFormat * 0.10) + (scoreActionVerbs * 0.10))

JOB DESCRIPTION:
${job.jobDescription}

CV TEXT:
${cv.extractedText}

Provide at least 3 keyword gaps, 3 suggestions, and 3 bullet rewrites. Keep all string values on single lines (no newlines within strings).`;

  const result = await generateJSON<AtsResult>(prompt, systemInstruction);

  const clamp = (v: number) => Math.min(100, Math.max(0, Math.round(v || 0)));

  const normalized: AtsResult = {
    score: clamp(result.score),
    scoreKeywordMatch: clamp(result.scoreKeywordMatch),
    scoreExperience: clamp(result.scoreExperience),
    scoreEducation: clamp(result.scoreEducation),
    scoreFormat: clamp(result.scoreFormat),
    scoreActionVerbs: clamp(result.scoreActionVerbs),
    keywordGaps: Array.isArray(result.keywordGaps) ? result.keywordGaps : [],
    suggestions: Array.isArray(result.suggestions) ? result.suggestions : [],
    bulletRewrites: Array.isArray(result.bulletRewrites) ? result.bulletRewrites : [],
  };

  // Save analysis to DB
  const analysis = await prisma.atsAnalysis.create({
    data: {
      jobId,
      cvId: cv.id,
      score: normalized.score,
      scoreKeywordMatch: normalized.scoreKeywordMatch,
      scoreExperience: normalized.scoreExperience,
      scoreEducation: normalized.scoreEducation,
      scoreFormat: normalized.scoreFormat,
      scoreActionVerbs: normalized.scoreActionVerbs,
      keywordGaps: JSON.stringify(normalized.keywordGaps),
      suggestions: JSON.stringify(normalized.suggestions),
      bulletRewrites: JSON.stringify(normalized.bulletRewrites),
      latexDiff: '',
      optimizedCvText: '',
      optimizedPdfPath: '',
    },
  });

  return {
    ...normalized,
    id: analysis.id,
  };
}

// Step 2: Create optimized CV with user-selected suggestions
export async function createOptimizedCvFromAnalysis(
  analysisId: number,
  userId: number,
  selectedKeywords: string[],
  selectedSuggestions: string[],
  selectedBulletRewrites: { original: string; rewritten: string; reason: string }[]
): Promise<{
  optimizedPdfUrl: string;
  optimizedCvId: number;
  optimizedScore: number;
  optimizedScoreKeywordMatch: number;
  optimizedScoreExperience: number;
  optimizedScoreEducation: number;
  optimizedScoreFormat: number;
  optimizedScoreActionVerbs: number;
}> {
  const analysis = await prisma.atsAnalysis.findFirst({
    where: { id: analysisId },
    include: { job: true },
  });
  if (!analysis) throw new Error('Analysis not found');

  const job = analysis.job;
  if (job.userId !== userId) throw new Error('Not authorized');

  const profile = await prisma.profile.findUnique({ where: { userId } });
  const cv = await prisma.cv.findFirst({ where: { id: analysis.cvId, userId } });
  if (!cv || !cv.extractedText) throw new Error('CV not found');

  // Build a partial AtsResult with only user-selected items
  const selectedAnalysis: AtsResult = {
    score: analysis.score,
    scoreKeywordMatch: 0,
    scoreExperience: 0,
    scoreEducation: 0,
    scoreFormat: 0,
    scoreActionVerbs: 0,
    keywordGaps: selectedKeywords,
    suggestions: selectedSuggestions,
    bulletRewrites: selectedBulletRewrites,
  };

  // Generate optimized CV text with only selected changes
  const optimizedCvText = await generateOptimizedCv(cv.extractedText, job.jobDescription!, selectedAnalysis);

  // Generate PDF
  const pdfFilename = `optimized-cv-${job.id}-${Date.now()}.pdf`;
  const pdfPath = path.join(env.UPLOADS_DIR, 'optimized-cvs', pdfFilename);

  await generateOptimizedCvPdf({
    cvText: optimizedCvText,
    candidateName: profile?.fullName || 'Candidate',
    candidateEmail: profile?.email || '',
    candidatePhone: profile?.phone || '',
    candidateLocation: profile?.city ? `${profile.city}, ${profile.country}` : (profile?.country || ''),
    linkedinUrl: profile?.linkedinUrl || '',
    portfolioUrl: profile?.portfolioUrl || '',
    githubUrl: profile?.githubUrl || '',
    outputPath: pdfPath,
  });

  // Create a Cv record for the optimized CV
  const lastCv = await prisma.cv.findFirst({
    where: { userId },
    orderBy: { version: 'desc' },
  });

  const optimizedCv = await prisma.cv.create({
    data: {
      userId,
      filename: pdfFilename,
      originalName: `Optimized CV - ${job.company} - ${job.role}`,
      filePath: pdfPath,
      extractedText: optimizedCvText,
      version: (lastCv?.version || 0) + 1,
      isActive: false,
      cvType: 'secondary',
      jobId: job.id,
      atsAnalysisId: analysisId,
    },
  });

  // Update analysis record with the generated CV
  await prisma.atsAnalysis.update({
    where: { id: analysisId },
    data: {
      optimizedCvText,
      optimizedPdfPath: pdfFilename,
      optimizedCvId: optimizedCv.id,
    },
  });

  // Re-score the optimized CV
  const scores = await scoreOptimizedCv(analysisId, userId);

  return {
    optimizedPdfUrl: `/downloads/${pdfFilename}`,
    optimizedCvId: optimizedCv.id,
    ...scores,
  };
}

// Score the optimized CV against the same job description
export async function scoreOptimizedCv(
  analysisId: number,
  userId: number
): Promise<{
  optimizedScore: number;
  optimizedScoreKeywordMatch: number;
  optimizedScoreExperience: number;
  optimizedScoreEducation: number;
  optimizedScoreFormat: number;
  optimizedScoreActionVerbs: number;
}> {
  const analysis = await prisma.atsAnalysis.findFirst({
    where: { id: analysisId },
    include: { job: true },
  });
  if (!analysis || !analysis.optimizedCvText) throw new Error('No optimized CV found');
  if (analysis.job.userId !== userId) throw new Error('Not authorized');

  const prompt = `Score the following CV against the job description. Return JSON with EXACTLY this structure:
{
  "score": <integer 0-100>,
  "scoreKeywordMatch": <integer 0-100>,
  "scoreExperience": <integer 0-100>,
  "scoreEducation": <integer 0-100>,
  "scoreFormat": <integer 0-100>,
  "scoreActionVerbs": <integer 0-100>
}

The total score = round((scoreKeywordMatch * 0.4) + (scoreExperience * 0.25) + (scoreEducation * 0.15) + (scoreFormat * 0.10) + (scoreActionVerbs * 0.10))

JOB DESCRIPTION:
${analysis.job.jobDescription}

CV TEXT:
${analysis.optimizedCvText}`;

  const systemInstruction = `You are an expert ATS scoring system. Return only valid JSON with the exact fields requested. Do not include any control characters or newlines within JSON string values.`;

  const result = await generateJSON<{ score: number; scoreKeywordMatch: number; scoreExperience: number; scoreEducation: number; scoreFormat: number; scoreActionVerbs: number }>(prompt, systemInstruction);

  const clamp = (v: number) => Math.min(100, Math.max(0, Math.round(v || 0)));

  const scores = {
    optimizedScore: clamp(result.score),
    optimizedScoreKeywordMatch: clamp(result.scoreKeywordMatch),
    optimizedScoreExperience: clamp(result.scoreExperience),
    optimizedScoreEducation: clamp(result.scoreEducation),
    optimizedScoreFormat: clamp(result.scoreFormat),
    optimizedScoreActionVerbs: clamp(result.scoreActionVerbs),
  };

  await prisma.atsAnalysis.update({
    where: { id: analysisId },
    data: scores,
  });

  return scores;
}

// --- Generate an ATS-optimized version of the CV ---
async function generateOptimizedCv(
  originalCvText: string,
  jobDescription: string,
  analysis: AtsResult
): Promise<string> {
  const keywordsSection = analysis.keywordGaps.length > 0
    ? `MISSING KEYWORDS TO ADD: ${analysis.keywordGaps.join(', ')}`
    : 'No additional keywords to add.';

  const rewritesSection = analysis.bulletRewrites.length > 0
    ? `BULLET REWRITES TO APPLY:\n${analysis.bulletRewrites.map((br) => `- "${br.original}" → "${br.rewritten}"`).join('\n')}`
    : 'No bullet rewrites to apply.';

  const suggestionsSection = analysis.suggestions.length > 0
    ? `SUGGESTIONS TO APPLY:\n${analysis.suggestions.map((s) => `- ${s}`).join('\n')}`
    : 'No additional suggestions.';

  const prompt = `You are an ATS optimization expert. Take the candidate's original CV text and create an ATS-optimized version for the target job.

ORIGINAL CV:
${originalCvText}

JOB DESCRIPTION:
${jobDescription}

${keywordsSection}

${rewritesSection}

${suggestionsSection}

INSTRUCTIONS:
1. Do NOT include the candidate's name, contact info, email, phone, location, or URLs at the top — those are added separately. Start directly with the first section (e.g. Summary).
2. Keep the SAME structure and sections as the original CV
3. Apply all the bullet rewrites listed above
4. Naturally incorporate the missing keywords where they fit
5. Use consistent formatting: use – for ALL bullets (never bold bullets), use plain section headers like "Summary", "Work Experience", etc.
6. For Technical Skills, use the format "Category: item1, item2, item3" on each line (e.g. "Testing: Manual Testing, Functional Testing")
7. Do NOT invent new experience or skills — only rephrase and add relevant keywords
8. Do NOT add markdown formatting, bold markers (**), or asterisks — plain text only
9. Keep it concise and professional
10. Return ONLY the optimized CV text, nothing else
11. For Selected Projects, format each project title line as: "Project Name | Company" with a pipe separator. Example: "RIS / LAB — Radiology Information System | BugVerse". Never concatenate the company directly to the project name.
12. For "Other Projects:" lists, format as: "Other Projects: Project1, Project2, Project3"`;

  const systemInstruction = `You are a professional CV/resume writer specializing in ATS optimization.
Output only the optimized CV text. No explanations, no headers like "Here is...", just the CV content.`;

  return generateContent(prompt, systemInstruction);
}
