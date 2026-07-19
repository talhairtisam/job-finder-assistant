export interface Profile {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  portfolioUrl: string;
  githubUrl: string;
  website: string;
  address: string;
  city: string;
  country: string;
  summary: string;
  skills: string;
  experience: string;
  education: string;
  workAuthorization: string;
  salaryExpectations: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateProfileInput {
  fullName?: string;
  email?: string;
  phone?: string;
  linkedinUrl?: string;
  portfolioUrl?: string;
  githubUrl?: string;
  website?: string;
  address?: string;
  city?: string;
  country?: string;
  summary?: string;
  skills?: string;
  experience?: string;
  education?: string;
  workAuthorization?: string;
  salaryExpectations?: string;
}
