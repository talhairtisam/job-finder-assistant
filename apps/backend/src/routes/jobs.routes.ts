import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';
import { createActivityLog } from './activityLogs.routes.js';

const router = Router();
const prisma = new PrismaClient();

// Create job
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { company, role, location, jobUrl, jobDescription, skills, platform } = req.body;
    if (!company || !role) {
      res.status(400).json({ success: false, error: 'Company and role are required' });
      return;
    }

    const job = await prisma.job.create({
      data: {
        userId: req.userId!,
        company,
        role,
        location: location || '',
        jobUrl: jobUrl || '',
        jobDescription: jobDescription || '',
        skills: skills || '',
        platform: platform || new URL(jobUrl || 'http://unknown').hostname,
        scrapedAt: jobDescription ? new Date() : null,
      },
    });

    // Log activity
    await createActivityLog(
      req.userId!,
      'job_saved',
      job.id,
      JSON.stringify({ company, role, platform: job.platform })
    );

    res.status(201).json({ success: true, data: job });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// List jobs with pagination
router.get('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const { status, search, dateFilter, dateFrom, dateTo } = req.query;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { userId: req.userId! };

    // Status filter
    if (status && status !== 'All') {
      where.status = status as string;
    }

    // Search filter (SQLite's contains is case-insensitive by default)
    if (search && typeof search === 'string') {
      where.OR = [
        { company: { contains: search } },
        { role: { contains: search } },
      ];
    }

    // Date filter
    if (dateFilter && dateFilter !== 'all') {
      const now = new Date();
      let startDate: Date | undefined;
      let endDate: Date | undefined;

      switch (dateFilter) {
        case 'today':
          startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
          endDate = now;
          break;
        case 'weekly':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          endDate = now;
          break;
        case 'monthly':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          endDate = now;
          break;
        case 'yearly':
          startDate = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
          endDate = now;
          break;
        case 'custom':
          if (dateFrom) startDate = new Date(dateFrom as string);
          if (dateTo) {
            endDate = new Date(dateTo as string);
            // Set to end of day
            endDate.setHours(23, 59, 59, 999);
          }
          break;
      }

      if (startDate || endDate) {
        where.createdAt = {};
        if (startDate) (where.createdAt as Record<string, unknown>).gte = startDate;
        if (endDate) (where.createdAt as Record<string, unknown>).lte = endDate;
      }
    }

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where,
        include: {
          coverLetters: { orderBy: { createdAt: 'desc' }, take: 1 },
          atsAnalyses: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.job.count({ where }),
    ]);

    res.json({
      success: true,
      data: {
        jobs,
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

// Get single job
router.get('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const job = await prisma.job.findFirst({
      where: { id: parseInt(req.params.id), userId: req.userId! },
      include: {
        coverLetters: { orderBy: { createdAt: 'desc' } },
        atsAnalyses: { orderBy: { createdAt: 'desc' } },
        autofillSessions: {
          orderBy: { createdAt: 'desc' },
          include: { entries: { orderBy: { id: 'asc' } } },
        },
      },
    });

    if (!job) {
      res.status(404).json({ success: false, error: 'Job not found' });
      return;
    }

    res.json({ success: true, data: job });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Update job status
router.put('/:id/status', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { status } = req.body;
    const validStatuses = ['Saved', 'Applied', 'Screening', 'Assessment', 'Interview', 'Final Round', 'Offer', 'Hired', 'Rejected', 'In Progress', 'Submitted'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ success: false, error: `Status must be one of: ${validStatuses.join(', ')}` });
      return;
    }

    const oldJob = await prisma.job.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    const job = await prisma.job.update({
      where: { id: parseInt(req.params.id) },
      data: {
        status,
        submittedAt: status === 'Submitted' ? new Date() : undefined,
      },
    });

    // Log activity
    await createActivityLog(
      req.userId!,
      'status_changed',
      job.id,
      JSON.stringify({ from: oldJob?.status, to: status })
    );

    res.json({ success: true, data: job });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Update job details
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const { company, role, location, jobUrl, jobDescription, platform, notes, status } = req.body;

    const job = await prisma.job.update({
      where: { id: parseInt(req.params.id) },
      data: {
        ...(company !== undefined && { company }),
        ...(role !== undefined && { role }),
        ...(location !== undefined && { location }),
        ...(jobUrl !== undefined && { jobUrl }),
        ...(jobDescription !== undefined && { jobDescription }),
        ...(platform !== undefined && { platform }),
        ...(notes !== undefined && { notes }),
        ...(status !== undefined && { status }),
      },
    });

    res.json({ success: true, data: job });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

// Delete job
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const job = await prisma.job.findUnique({
      where: { id: parseInt(req.params.id) },
    });

    await prisma.job.delete({ where: { id: parseInt(req.params.id) } });

    // Log activity
    if (job) {
      await createActivityLog(
        req.userId!,
        'job_deleted',
        undefined,
        JSON.stringify({ company: job.company, role: job.role })
      );
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
