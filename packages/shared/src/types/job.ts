export type JobStatus = 'Saved' | 'In Progress' | 'Submitted';

export interface Job {
  id: number;
  userId: number;
  company: string;
  role: string;
  location: string;
  jobUrl: string;
  jobDescription: string;
  skills: string;
  platform: string;
  status: JobStatus;
  notes: string;
  scrapedAt: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateJobInput {
  company: string;
  role: string;
  location?: string;
  jobUrl?: string;
  jobDescription?: string;
  skills?: string;
  platform?: string;
}

export interface ScrapedJobData {
  title: string;
  company: string;
  location: string;
  description: string;
  skills: string[];
  url: string;
  platform: string;
}
