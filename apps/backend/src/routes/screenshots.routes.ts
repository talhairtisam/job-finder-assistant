import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';
import { createActivityLog } from './activityLogs.routes.js';

const router = Router();
const prisma = new PrismaClient();

// Configure multer for screenshot uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const uploadDir = 'uploads/screenshots';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `screenshot-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (_req, file, cb) => {
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only PNG, JPEG, JPG, and WEBP are allowed.'));
    }
  },
});

// Upload screenshot
router.post('/upload', authMiddleware, upload.single('screenshot'), async (req: AuthRequest, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No file uploaded' });
      return;
    }

    const { jobId, autofillSessionId, pageUrl, pageTitle } = req.body;

    const screenshot = await prisma.screenshot.create({
      data: {
        userId: req.userId!,
        jobId: jobId ? parseInt(jobId) : null,
        autofillSessionId: autofillSessionId ? parseInt(autofillSessionId) : null,
        filename: req.file.filename,
        filePath: `/uploads/screenshots/${req.file.filename}`,
        pageUrl: pageUrl || '',
        pageTitle: pageTitle || '',
      },
    });

    // Create activity log
    await createActivityLog(
      req.userId!,
      'screenshot_captured',
      jobId ? parseInt(jobId) : undefined,
      JSON.stringify({ pageTitle, pageUrl })
    );

    res.status(201).json({ success: true, data: screenshot });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Get screenshots for a specific job
router.get('/job/:jobId', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const jobId = parseInt(req.params.jobId);

    // Verify job belongs to user
    const job = await prisma.job.findFirst({
      where: { id: jobId, userId: req.userId! },
    });

    if (!job) {
      res.status(404).json({ success: false, error: 'Job not found' });
      return;
    }

    const screenshots = await prisma.screenshot.findMany({
      where: { jobId },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: screenshots });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Get all screenshots for the user
router.get('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const screenshots = await prisma.screenshot.findMany({
      where: { userId: req.userId! },
      include: {
        job: {
          select: {
            id: true,
            company: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: screenshots });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Delete screenshot
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const screenshotId = parseInt(req.params.id);

    // Find screenshot and verify ownership
    const screenshot = await prisma.screenshot.findFirst({
      where: { id: screenshotId, userId: req.userId! },
    });

    if (!screenshot) {
      res.status(404).json({ success: false, error: 'Screenshot not found' });
      return;
    }

    // Delete file from filesystem
    const filePath = path.join(process.cwd(), 'uploads', 'screenshots', screenshot.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Delete from database
    await prisma.screenshot.delete({
      where: { id: screenshotId },
    });

    res.json({ success: true, message: 'Screenshot deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
