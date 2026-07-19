export interface Screenshot {
  id: number;
  userId: number;
  jobId?: number;
  autofillSessionId?: number;
  filename: string;
  filePath: string;
  pageUrl: string;
  pageTitle: string;
  createdAt: string;
}
