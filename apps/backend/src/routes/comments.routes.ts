import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';

const router = Router();
const prisma = new PrismaClient();

// Get comments for a job
router.get('/job/:jobId', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const comments = await prisma.comment.findMany({
      where: {
        jobId: parseInt(req.params.jobId),
        userId: req.userId!,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: comments });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Create a comment
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { jobId, content } = req.body;

    if (!jobId || !content) {
      res.status(400).json({ success: false, error: 'jobId and content are required' });
      return;
    }

    const comment = await prisma.comment.create({
      data: {
        userId: req.userId!,
        jobId: parseInt(jobId),
        content,
      },
    });

    res.status(201).json({ success: true, data: comment });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Update a comment
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { content } = req.body;

    const comment = await prisma.comment.update({
      where: { id: parseInt(req.params.id) },
      data: { content },
    });

    res.json({ success: true, data: comment });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Delete a comment
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.comment.delete({
      where: { id: parseInt(req.params.id) },
    });

    res.json({ success: true, data: { id: parseInt(req.params.id) } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
