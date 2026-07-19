import { Router, Response } from 'express';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';
import { generateCoverLetter } from '../services/coverLetter.service.js';
import { analyzeAts, createOptimizedCvFromAnalysis } from '../services/ats.service.js';
import { createActivityLog } from './activityLogs.routes.js';

const router = Router();

// Generate cover letter for a job
router.post('/:id/cover-letter', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const jobId = parseInt(req.params.id);
    const { customInstructions } = req.body;

    const result = await generateCoverLetter(jobId, req.userId!, customInstructions);

    // Log activity
    await createActivityLog(
      req.userId!,
      'cover_letter_generated',
      jobId,
      customInstructions ? 'With custom instructions' : ''
    );

    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Cover letter generation error:', err);
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// ATS analysis for a job (analyze only — no CV generation)
router.post('/:id/ats', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const jobId = parseInt(req.params.id);
    const { cvId } = req.body;

    const result = await analyzeAts(jobId, req.userId!, cvId);

    // Log activity
    await createActivityLog(
      req.userId!,
      'ats_analysis_run',
      jobId,
      JSON.stringify({ score: result.score })
    );

    res.json({ success: true, data: result });
  } catch (err) {
    console.error('ATS analysis error:', err);
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Create optimized CV from ATS analysis with user-selected suggestions
router.post('/:id/ats/create-cv', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { analysisId, selectedKeywords, selectedSuggestions, selectedBulletRewrites } = req.body;

    if (!analysisId) {
      res.status(400).json({ success: false, error: 'analysisId is required' });
      return;
    }

    const result = await createOptimizedCvFromAnalysis(
      analysisId,
      req.userId!,
      selectedKeywords || [],
      selectedSuggestions || [],
      selectedBulletRewrites || []
    );
    res.json({ success: true, data: result });
  } catch (err) {
    console.error('Create optimized CV error:', err);
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
