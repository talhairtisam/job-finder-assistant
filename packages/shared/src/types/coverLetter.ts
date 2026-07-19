export interface CoverLetter {
  id: number;
  jobId: number;
  content: string;
  pdfPath: string | null;
  customInstructions: string;
  modelUsed: string;
  createdAt: string;
}

export interface AtsAnalysis {
  id: number;
  jobId: number;
  cvId: number;
  score: number;
  keywordGaps: string[];
  suggestions: string[];
  bulletRewrites: BulletRewrite[];
  latexDiff: string;
  modelUsed: string;
  createdAt: string;
}

export interface BulletRewrite {
  original: string;
  rewritten: string;
  reason: string;
}

export interface GenerateCoverLetterInput {
  customInstructions?: string;
}

export interface AtsAnalysisInput {
  cvId?: number;
}
