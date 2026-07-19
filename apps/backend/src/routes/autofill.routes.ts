import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';
import { generateAutofillValues } from '../services/autofill.service.js';
import { saveSession, confirmSession, getInsights, getPastMappings } from '../services/autofillLearning.service.js';
import { createActivityLog } from './activityLogs.routes.js';

const router = Router();
const prisma = new PrismaClient();

// Generate AI-powered autofill values for form fields
router.post('/generate', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { fields, jobDescription, pageUrl, pageTitle, jobId } = req.body;

    if (!fields || !Array.isArray(fields) || fields.length === 0) {
      res.status(400).json({ success: false, error: 'No form fields provided' });
      return;
    }

    // Get profile
    const profile = await prisma.profile.findUnique({
      where: { userId: req.userId! },
    });

    if (!profile) {
      res.status(404).json({ success: false, error: 'Profile not found' });
      return;
    }

    // Get past mappings for learning context
    const pastMappings = await getPastMappings(req.userId!);

    const result = await generateAutofillValues(fields, profile as any, jobDescription, pastMappings);

    // Save session for learning (linked to job if provided)
    const sessionId = await saveSession({
      userId: req.userId!,
      jobId: jobId ? parseInt(jobId, 10) : undefined,
      pageUrl: pageUrl || '',
      pageTitle: pageTitle || '',
      fields,
      values: result.values,
      empty: result.empty,
    });

    res.json({ success: true, data: { ...result, sessionId } });
  } catch (err) {
    console.error('Autofill generation error:', err);
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Confirm an autofill session (user clicked "Confirm Fill")
router.post('/confirm/:sessionId', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const sessionId = parseInt(req.params.sessionId, 10);
    await confirmSession(sessionId);

    // Get session to log activity
    const session = await prisma.autofillSession.findUnique({
      where: { id: sessionId },
    });

    if (session) {
      await createActivityLog(
        req.userId!,
        'autofill_completed',
        session.jobId || undefined,
        JSON.stringify({ filledCount: session.filledCount, totalFields: session.totalFields })
      );
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Autofill confirm error:', err);
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Get all autofill sessions with field details
router.get('/sessions', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const sessions = await prisma.autofillSession.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      include: {
        entries: { orderBy: { id: 'asc' } },
      },
    });
    res.json({ success: true, data: sessions });
  } catch (err) {
    console.error('Autofill sessions error:', err);
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Get autofill learning insights
router.get('/insights', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const insights = await getInsights(req.userId!);
    res.json({ success: true, data: insights });
  } catch (err) {
    console.error('Autofill insights error:', err);
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
