import { Router, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env.js';

const router = Router();

router.get('/:file', (req: Request, res: Response) => {
  const filename = req.params.file;

  // Prevent directory traversal
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
    res.status(400).json({ success: false, error: 'Invalid filename' });
    return;
  }

  // Check cover-letters directory first, then cvs, then optimized-cvs
  const coverLetterPath = path.join(env.UPLOADS_DIR, 'cover-letters', filename);
  const cvPath = path.join(env.UPLOADS_DIR, 'cvs', filename);
  const optimizedCvPath = path.join(env.UPLOADS_DIR, 'optimized-cvs', filename);

  let filePath: string;
  let downloadName: string = filename;

  if (fs.existsSync(coverLetterPath)) {
    filePath = coverLetterPath;
    downloadName = 'JOB-Finder-Assistant-Cover-Letter.pdf';
  } else if (fs.existsSync(optimizedCvPath)) {
    filePath = optimizedCvPath;
    downloadName = 'Optimized_CV.pdf';
  } else if (fs.existsSync(cvPath)) {
    filePath = cvPath;
  } else {
    res.status(404).json({ success: false, error: 'File not found' });
    return;
  }

  res.download(filePath, downloadName);
});

export default router;
