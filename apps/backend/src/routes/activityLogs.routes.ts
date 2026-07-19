import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';

const router = Router();
const prisma = new PrismaClient();

// Get all activity logs for the user (with pagination)
router.get('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const skip = (page - 1) * limit;

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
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
        skip,
        take: limit,
      }),
      prisma.activityLog.count({
        where: { userId: req.userId! },
      }),
    ]);

    res.json({
      success: true,
      data: {
        logs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Get activity logs for a specific job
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

    const logs = await prisma.activityLog.findMany({
      where: { jobId },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: logs });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Create activity log (typically called internally by other services)
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { jobId, action, details } = req.body;

    if (!action) {
      res.status(400).json({ success: false, error: 'Action is required' });
      return;
    }

    const log = await prisma.activityLog.create({
      data: {
        userId: req.userId!,
        jobId: jobId ? parseInt(jobId) : null,
        action,
        details: details || '',
      },
    });

    res.status(201).json({ success: true, data: log });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Helper function to create activity log (can be imported by other services)
export async function createActivityLog(
  userId: number,
  action: string,
  jobId?: number,
  details?: string
) {
  try {
    return await prisma.activityLog.create({
      data: {
        userId,
        jobId: jobId || null,
        action,
        details: details || '',
      },
    });
  } catch (err) {
    console.error('Failed to create activity log:', err);
    return null;
  }
}

export default router;
