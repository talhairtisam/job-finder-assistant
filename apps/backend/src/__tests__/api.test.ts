import { describe, it, expect, beforeAll } from 'vitest';

const API_URL = 'http://localhost:8008';
let token: string;

describe('Backend API', () => {
  describe('POST /auth/login', () => {
    it('should return 401 for wrong password', async () => {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'wrongpassword' }),
      });
      const json = await res.json();
      expect(res.status).toBe(401);
      expect(json.success).toBe(false);
    });

    it('should return token for correct password', async () => {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: 'changeme123' }),
      });
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.token).toBeDefined();
      token = json.data.token;
    });
  });

  describe('GET /profile', () => {
    it('should return 401 without token', async () => {
      const res = await fetch(`${API_URL}/profile`);
      expect(res.status).toBe(401);
    });

    it('should return profile with token', async () => {
      const res = await fetch(`${API_URL}/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.fullName).toBeDefined();
    });
  });

  describe('Jobs CRUD', () => {
    let jobId: number;

    it('should create a job', async () => {
      const res = await fetch(`${API_URL}/jobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          company: 'Test Corp',
          role: 'QA Engineer',
          location: 'Remote',
          jobUrl: 'https://example.com/job/123',
          jobDescription: 'We are looking for a QA Engineer...',
        }),
      });
      const json = await res.json();
      expect(res.status).toBe(201);
      expect(json.success).toBe(true);
      expect(json.data.company).toBe('Test Corp');
      jobId = json.data.id;
    });

    it('should list jobs', async () => {
      const res = await fetch(`${API_URL}/jobs`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.data.length).toBeGreaterThan(0);
    });

    it('should get a single job', async () => {
      const res = await fetch(`${API_URL}/jobs/${jobId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.data.company).toBe('Test Corp');
    });

    it('should update job status', async () => {
      const res = await fetch(`${API_URL}/jobs/${jobId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status: 'Submitted' }),
      });
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.data.status).toBe('Submitted');
    });

    it('should delete a job', async () => {
      const res = await fetch(`${API_URL}/jobs/${jobId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.success).toBe(true);
    });
  });

  describe('GET /health', () => {
    it('should return health status', async () => {
      const res = await fetch(`${API_URL}/health`);
      const json = await res.json();
      expect(res.status).toBe(200);
      expect(json.status).toBe('ok');
    });
  });
});
