import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

const router = Router();
const prisma = new PrismaClient();

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { password } = req.body;
    if (!password) {
      res.status(400).json({ success: false, error: 'Password is required' });
      return;
    }

    let user = await prisma.user.findFirst();

    // First-run bootstrap: create account + empty profile when DB has no user
    if (!user) {
      if (password !== env.DEFAULT_PASSWORD) {
        res.status(401).json({
          success: false,
          error: 'Set DEFAULT_PASSWORD in .env and use that password on first login',
        });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      user = await prisma.user.create({
        data: {
          passwordHash,
          profile: { create: {} },
        },
      });
    } else {
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ success: false, error: 'Invalid password' });
        return;
      }
    }

    const token = jwt.sign({ userId: user.id }, env.JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, data: { token } });
  } catch (err) {
    res.status(500).json({ success: false, error: (err as Error).message });
  }
});

export default router;
