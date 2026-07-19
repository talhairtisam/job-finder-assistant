import cors from 'cors';

export const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) {
      callback(null, true);
      return;
    }
    // Allow frontend dev server
    if (origin === 'http://localhost:3008') {
      callback(null, true);
      return;
    }
    // Allow Chrome extensions
    if (origin.startsWith('chrome-extension://')) {
      callback(null, true);
      return;
    }
    callback(null, true); // Allow all in development
  },
  credentials: true,
};
