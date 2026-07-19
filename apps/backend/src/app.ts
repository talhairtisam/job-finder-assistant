import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { corsOptions } from './config/cors.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import jobsRoutes from './routes/jobs.routes.js';
import cvRoutes from './routes/cv.routes.js';
import aiRoutes from './routes/ai.routes.js';
import autofillRoutes from './routes/autofill.routes.js';
import downloadsRoutes from './routes/downloads.routes.js';
import activityLogsRoutes from './routes/activityLogs.routes.js';
import screenshotsRoutes from './routes/screenshots.routes.js';
import commentsRoutes from './routes/comments.routes.js';

const app = express();

// Middleware
app.use(cors(corsOptions));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));

// Serve static files (screenshots, CVs, cover letters)
app.use('/uploads', express.static('uploads'));

// Routes
app.use('/auth', authRoutes);
app.use('/profile', profileRoutes);
app.use('/jobs', jobsRoutes);
app.use('/cv', cvRoutes);
app.use('/jobs', aiRoutes); // Mounts /jobs/:id/cover-letter and /jobs/:id/ats
app.use('/autofill', autofillRoutes);
app.use('/downloads', downloadsRoutes);
app.use('/activity-logs', activityLogsRoutes);
app.use('/screenshots', screenshotsRoutes);
app.use('/comments', commentsRoutes);

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handler
app.use(errorHandler);

export default app;
