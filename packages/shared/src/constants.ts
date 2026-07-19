export const API_BASE_URL = 'http://localhost:8008';
export const FRONTEND_URL = 'http://localhost:3008';

export const JOB_STATUSES = [
  'Saved',
  'Applied',
  'Screening',
  'Assessment',
  'Interview',
  'Final Round',
  'Offer',
  'Hired',
  'Rejected'
] as const;

// Include legacy statuses for filtering/tabs
export const ALL_JOB_STATUSES = [
  'Saved',
  'In Progress',
  'Submitted',
  'Applied',
  'Screening',
  'Assessment',
  'Interview',
  'Final Round',
  'Offer',
  'Hired',
  'Rejected'
] as const;

// Backward compatibility mapping for legacy statuses
export const LEGACY_STATUS_MAP: Record<string, typeof JOB_STATUSES[number]> = {
  'In Progress': 'Applied',
  'Submitted': 'Applied',
};
