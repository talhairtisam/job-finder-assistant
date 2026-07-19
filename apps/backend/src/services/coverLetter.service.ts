import { PrismaClient } from '@prisma/client';
import { generateContent } from './gemini.service.js';
import { generateCoverLetterPdf } from '../utils/pdfGenerator.js';
import path from 'path';
import { env } from '../config/env.js';

const prisma = new PrismaClient();

export async function generateCoverLetter(
  jobId: number,
  userId: number,
  customInstructions?: string
): Promise<{ content: string; pdfUrl: string; id: number }> {
  // Fetch job, profile, and active CV
  const [job, profile, activeCv] = await Promise.all([
    prisma.job.findFirst({ where: { id: jobId, userId } }),
    prisma.profile.findUnique({ where: { userId } }),
    prisma.cv.findFirst({ where: { userId, isActive: true } }),
  ]);

  if (!job) throw new Error('Job not found');
  if (!profile) throw new Error('Profile not found');

  // --- Step 1: System prompt with full candidate profile ---
  const candidateLocation = profile.city ? `${profile.city}, ${profile.country}` : (profile.country || '');

  const systemInstruction = `You are ${profile.fullName}. Write a very short cover letter body. It should read like a real person wrote it quickly — not polished, not templated.

ABOUT YOU:
- Name: ${profile.fullName}
- Location: ${candidateLocation}
- Summary: ${profile.summary}
- Skills: ${profile.skills}

${activeCv?.extractedText ? `YOUR CV:\n${activeCv.extractedText}` : ''}

RULES:
1. ONLY 3 short paragraphs. No greeting, no sign-off, no date.
2. Total: 80-120 words MAX. Shorter is better. Each paragraph 2-3 sentences max.
3. Use simple English. Write like you talk. Short sentences.
4. Focus on the JOB DESCRIPTION — pick out 2-3 specific requirements they mention and show how your experience matches those exact things.
5. Mention the company name once, naturally.
6. Paragraph 1: Why this role caught your eye — reference something specific from the job posting.
7. Paragraph 2: Your relevant experience that matches what they asked for. Be concrete — name tools, numbers, or results.
8. Paragraph 3: One sentence. You'd love to discuss further.
9. Plain text only. No markdown, no bold, no bullets.
10. BANNED phrases: "I am confident", "excited to bring", "leverage", "thrilled", "eager to contribute", "passionate about", "I believe I would be", "unique blend", "proven track record", "dynamic team", "hit the ground running".
11. BANNED openings: "I am writing to", "I am reaching out", "With X years of experience".
12. Just start naturally. Like "The ${job.role} role caught my attention because..." or "I saw your posting for..." — keep it casual-professional.

TONE: Direct, brief, human. Like a quick email to a hiring manager — not a formal letter.`;

  // --- Step 2: User prompt ---
  const prompt = `Write a cover letter body for:

JOB TITLE: ${job.role}
COMPANY: ${job.company}
${job.location ? `LOCATION: ${job.location}` : ''}

JOB DESCRIPTION:
${job.jobDescription || 'No detailed job description available.'}

${customInstructions ? `ADDITIONAL NOTES:\n${customInstructions}` : ''}

3 short paragraphs. 80-120 words MAX. Match your experience to the specific requirements in the job description. Simple English. No greeting or sign-off.`;

  // --- Step 3: Generate with AI ---
  const rawContent = await generateContent(prompt, systemInstruction);

  // --- Step 4: Clean the AI output ---
  const cleanedBody = cleanContent(rawContent, profile.fullName);

  // --- Step 5: Assemble the complete letter ---
  const fullLetter = assembleLetter({
    body: cleanedBody,
    candidateName: profile.fullName,
    candidateEmail: profile.email,
    candidatePhone: profile.phone,
    candidateLocation,
    portfolioUrl: profile.portfolioUrl,
    linkedinUrl: profile.linkedinUrl,
    githubUrl: profile.githubUrl,
    company: job.company,
  });

  // --- Step 6: Generate PDF ---
  const nameSlug = (profile.fullName || 'candidate').toLowerCase().replace(/\s+/g, '-');
  const pdfFilename = `${nameSlug}-cover-letter.pdf`;
  const pdfPath = path.join(env.UPLOADS_DIR, 'cover-letters', pdfFilename);

  await generateCoverLetterPdf({
    body: cleanedBody,
    candidateName: profile.fullName,
    candidateEmail: profile.email,
    candidatePhone: profile.phone,
    candidateLocation,
    portfolioUrl: profile.portfolioUrl,
    linkedinUrl: profile.linkedinUrl,
    githubUrl: profile.githubUrl,
    company: job.company,
    role: job.role,
    outputPath: pdfPath,
  });

  // --- Step 7: Save to DB ---
  const coverLetter = await prisma.coverLetter.create({
    data: {
      jobId,
      content: fullLetter,
      pdfPath: pdfFilename,
      customInstructions: customInstructions || '',
    },
  });

  // Update job status to In Progress if still Saved
  if (job.status === 'Saved') {
    await prisma.job.update({
      where: { id: jobId },
      data: { status: 'In Progress' },
    });
  }

  return {
    content: fullLetter,
    pdfUrl: `/downloads/${pdfFilename}`,
    id: coverLetter.id,
  };
}

// --- Post-processing: strip unwanted AI additions ---
function cleanContent(raw: string, candidateName: string): string {
  let text = raw.trim();

  // Remove markdown code blocks
  text = text.replace(/```[\s\S]*?```/g, '');
  text = text.replace(/`([^`]+)`/g, '$1');

  // Remove markdown bold/italic
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1');
  text = text.replace(/\*([^*]+)\*/g, '$1');
  text = text.replace(/__([^_]+)__/g, '$1');
  text = text.replace(/_([^_]+)_/g, '$1');

  // Remove any "Dear..." salutation line at the start
  text = text.replace(/^Dear\s+[^\n]*[\n,]*/i, '');

  // Remove "Sincerely/Best/Regards..." closing at the end
  text = text.replace(/\n*(Sincerely|Best regards|Kind regards|Regards|Warm regards|Best|Yours truly|Respectfully|Thank you)[,\s]*\n*.*/is, '');

  // Remove candidate name if AI appended it
  const nameEscaped = candidateName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  text = text.replace(new RegExp(`\\n*${nameEscaped}\\s*$`, 'i'), '');

  // Remove any [brackets] the AI might include
  text = text.replace(/\[.*?\]/g, '');

  // Clean up whitespace
  text = text.replace(/\n{3,}/g, '\n\n');
  text = text.trim();

  return text;
}

// --- Assemble the complete letter text (for display) ---
function assembleLetter(opts: {
  body: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  candidateLocation: string;
  portfolioUrl: string;
  linkedinUrl: string;
  githubUrl: string;
  company: string;
}): string {
  const { body, candidateName, candidateEmail, candidatePhone, candidateLocation, portfolioUrl, linkedinUrl, githubUrl, company } = opts;

  const contactParts = [candidateEmail, candidatePhone, candidateLocation].filter(Boolean);
  const linkParts = [portfolioUrl, linkedinUrl, githubUrl].filter(Boolean);
  const date = new Date().toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  const lines = [
    candidateName,
    contactParts.join('  |  '),
    ...(linkParts.length > 0 ? [linkParts.join('  |  ')] : []),
    date,
    '',
    `Dear ${company} Hiring Team,`,
    '',
    body,
    '',
    'Sincerely,',
    candidateName,
  ];

  return lines.join('\n');
}
