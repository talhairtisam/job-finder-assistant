import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthRequest, authMiddleware } from '../middleware/auth.js';

const router = Router();
const prisma = new PrismaClient();

router.get('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const profile = await prisma.profile.findUnique({
      where: { userId: req.userId! },
    });
    if (!profile) {
      res.status(404).json({ success: false, error: 'Profile not found' });
      return;
    }
    res.json({ success: true, data: profile });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

router.put('/', authMiddleware, async (req: AuthRequest, res: Response) => {
  try {
    const {
      fullName, preferredName, email, phone, whatsappNumber,
      linkedinUrl, portfolioUrl, githubUrl,
      website, address, city, country, summary, skills, tools,
      experience, education, projects,
      workAuthorization, salaryExpectations,
      previousRate, askingRate, availability, interviewAvailability,
    } = req.body;

    const profile = await prisma.profile.update({
      where: { userId: req.userId! },
      data: {
        ...(fullName !== undefined && { fullName }),
        ...(preferredName !== undefined && { preferredName }),
        ...(email !== undefined && { email }),
        ...(phone !== undefined && { phone }),
        ...(whatsappNumber !== undefined && { whatsappNumber }),
        ...(linkedinUrl !== undefined && { linkedinUrl }),
        ...(portfolioUrl !== undefined && { portfolioUrl }),
        ...(githubUrl !== undefined && { githubUrl }),
        ...(website !== undefined && { website }),
        ...(address !== undefined && { address }),
        ...(city !== undefined && { city }),
        ...(country !== undefined && { country }),
        ...(summary !== undefined && { summary }),
        ...(skills !== undefined && { skills }),
        ...(tools !== undefined && { tools }),
        ...(experience !== undefined && { experience: typeof experience === 'string' ? experience : JSON.stringify(experience) }),
        ...(education !== undefined && { education: typeof education === 'string' ? education : JSON.stringify(education) }),
        ...(projects !== undefined && { projects: typeof projects === 'string' ? projects : JSON.stringify(projects) }),
        ...(workAuthorization !== undefined && { workAuthorization }),
        ...(salaryExpectations !== undefined && { salaryExpectations }),
        ...(previousRate !== undefined && { previousRate }),
        ...(askingRate !== undefined && { askingRate }),
        ...(availability !== undefined && { availability }),
        ...(interviewAvailability !== undefined && { interviewAvailability }),
      },
    });

    res.json({ success: true, data: profile });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
