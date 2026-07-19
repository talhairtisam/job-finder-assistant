export interface ActivityLog {
  id: number;
  userId: number;
  jobId?: number;
  action: string;
  details: string;
  createdAt: string;
}

export type ActivityAction =
  | 'job_saved'
  | 'job_deleted'
  | 'status_changed'
  | 'cover_letter_generated'
  | 'ats_analysis_run'
  | 'cv_uploaded'
  | 'autofill_completed'
  | 'screenshot_captured';
