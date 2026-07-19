import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';
import { upload } from '../config/multer.js';
import { extractPdfText } from '../services/pdf.service.js';
import { createActivityLog } from './activityLogs.routes.js';

const router = Router();
const prisma = new PrismaClient();

// Upload CV
router.post('/upload', authMiddleware, upload.single('cv'), async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No file uploaded' });
      return;
    }

    // Extract text from PDF
    let extractedText = '';
    try {
      extractedText = await extractPdfText(req.file.path);
    } catch (e) {
      console.error('PDF text extraction failed:', e);
    }

    // Deactivate all existing CVs
    await prisma.cv.updateMany({
      where: { userId: req.userId!, isActive: true },
      data: { isActive: false },
    });

    // Get next version number
    const lastCv = await prisma.cv.findFirst({
      where: { userId: req.userId! },
      orderBy: { version: 'desc' },
    });

    const cv = await prisma.cv.create({
      data: {
        userId: req.userId!,
        filename: req.file.filename,
        originalName: req.file.originalname,
        filePath: req.file.path,
        extractedText,
        version: (lastCv?.version || 0) + 1,
        isActive: true,
        cvType: 'primary',
      },
    });

    // Log activity
    await createActivityLog(
      req.userId!,
      'cv_uploaded',
      undefined,
      JSON.stringify({ filename: req.file.originalname, version: cv.version })
    );

    res.status(201).json({ success: true, data: cv });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// List CVs (enriched with job info for secondary CVs)
router.get('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const cvs = await prisma.cv.findMany({
      where: { userId: req.userId! },
      orderBy: { version: 'desc' },
    });

    const enriched = await Promise.all(
      cvs.map(async (cv) => {
        if (cv.cvType === 'secondary' && cv.jobId) {
          const job = await prisma.job.findUnique({
            where: { id: cv.jobId },
            select: { company: true, role: true },
          });
          return { ...cv, job };
        }
        return { ...cv, job: null };
      })
    );

    res.json({ success: true, data: enriched });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Get CV text
router.get('/:id/text', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const cv = await prisma.cv.findFirst({
      where: { id: parseInt(req.params.id), userId: req.userId! },
    });

    if (!cv) {
      res.status(404).json({ success: false, error: 'CV not found' });
      return;
    }

    // If text hasn't been extracted yet, try now
    if (!cv.extractedText) {
      try {
        const text = await extractPdfText(cv.filePath);
        await prisma.cv.update({
          where: { id: cv.id },
          data: { extractedText: text },
        });
        res.json({ success: true, data: { ...cv, extractedText: text } });
        return;
      } catch {
        res.json({ success: true, data: cv });
        return;
      }
    }

    res.json({ success: true, data: cv });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Set a CV as primary (deactivates others)
router.patch('/:id/set-primary', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const cv = await prisma.cv.findFirst({
      where: { id: parseInt(req.params.id), userId: req.userId! },
    });

    if (!cv) {
      res.status(404).json({ success: false, error: 'CV not found' });
      return;
    }

    if (cv.cvType !== 'primary') {
      res.status(400).json({ success: false, error: 'Only primary CVs can be set as active' });
      return;
    }

    // Deactivate all CVs
    await prisma.cv.updateMany({
      where: { userId: req.userId!, isActive: true },
      data: { isActive: false },
    });

    // Activate selected
    await prisma.cv.update({
      where: { id: cv.id },
      data: { isActive: true },
    });

    res.json({ success: true, data: { ...cv, isActive: true } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Get active CV
router.get('/active', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const cv = await prisma.cv.findFirst({
      where: { userId: req.userId!, isActive: true },
    });
    if (!cv) {
      res.status(404).json({ success: false, error: 'No active CV found' });
      return;
    }
    res.json({ success: true, data: cv });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
