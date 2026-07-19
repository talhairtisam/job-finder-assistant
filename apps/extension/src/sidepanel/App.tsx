import React, { useState, useEffect, useCallback } from 'react';

const API_URL = 'http://localhost:8008';

interface ScrapedJob {
  title: string;
  company: string;
  location: string;
  description: string;
  skills: string[];
  url: string;
  platform: string;
}

interface Profile {
  fullName: string;
  preferredName: string;
  email: string;
  phone: string;
  whatsappNumber: string;
  linkedinUrl: string;
  portfolioUrl: string;
  githubUrl: string;
  website: string;
  address: string;
  city: string;
  country: string;
  summary: string;
  skills: string;
  tools: string;
  experience: string;
  projects: string;
  workAuthorization: string;
  salaryExpectations: string;
  previousRate: string;
  askingRate: string;
  availability: string;
  interviewAvailability: string;
}

type View = 'login' | 'main';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<View>('login');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loading, setLoading] = useState(false);

  // Main state
  const [scrapedJob, setScrapedJob] = useState<ScrapedJob | null>(null);
  const [autoScrape, setAutoScrape] = useState(false);
  const [currentTab, setCurrentTab] = useState<{ url?: string; title?: string }>({});
  const [profile, setProfile] = useState<Profile | null>(null);
  const [savedJobId, setSavedJobId] = useState<number | null>(null);
  const [status, setStatus] = useState('');

  // Cover letter state
  const [customInstructions, setCustomInstructions] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [coverLetterPdf, setCoverLetterPdf] = useState('');
  const [generatingCL, setGeneratingCL] = useState(false);

  // ATS state
  const [atsScore, setAtsScore] = useState<number | null>(null);
  const [atsAnalysisId, setAtsAnalysisId] = useState<number | null>(null);
  const [atsKeywords, setAtsKeywords] = useState<string[]>([]);
  const [atsSuggestions, setAtsSuggestions] = useState<string[]>([]);
  const [atsBulletRewrites, setAtsBulletRewrites] = useState<{ original: string; rewritten: string; reason: string }[]>([]);
  const [selectedKeywords, setSelectedKeywords] = useState<Set<number>>(new Set());
  const [selectedSuggestions, setSelectedSuggestions] = useState<Set<number>>(new Set());
  const [selectedRewrites, setSelectedRewrites] = useState<Set<number>>(new Set());
  const [optimizedPdfUrl, setOptimizedPdfUrl] = useState<string | null>(null);
  const [analyzingAts, setAnalyzingAts] = useState(false);
  const [creatingCv, setCreatingCv] = useState(false);

  // ATS criteria scores
  const [atsScores, setAtsScores] = useState<{ scoreKeywordMatch: number; scoreExperience: number; scoreEducation: number; scoreFormat: number; scoreActionVerbs: number } | null>(null);
  const [optimizedScores, setOptimizedScores] = useState<{ optimizedScore: number; optimizedScoreKeywordMatch: number; optimizedScoreExperience: number; optimizedScoreEducation: number; optimizedScoreFormat: number; optimizedScoreActionVerbs: number } | null>(null);

  // Autofill
  const [autofillValues, setAutofillValues] = useState<{ index: number; value: string; fieldLabel: string }[]>([]);
  const [autofillEmpty, setAutofillEmpty] = useState<{ index: number; fieldLabel: string; reason: string }[]>([]);
  const [showAutofillConfirm, setShowAutofillConfirm] = useState(false);
  const [scanningForm, setScanningForm] = useState(false);
  const [autofillSessionId, setAutofillSessionId] = useState<number | null>(null);
  const [capturingScreenshot, setCapturingScreenshot] = useState(false);

  // Autofill Insights
  const [showInsights, setShowInsights] = useState(false);
  const [insights, setInsights] = useState<{
    totalSessions: number;
    avgFillRate: number;
    missingFields: { fieldLabel: string; profileField: string; occurrences: number; percentage: number; commonReason: string }[];
  } | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);

  // Section toggles
  const [expandJD, setExpandJD] = useState(false);
  const [expandCL, setExpandCL] = useState(false);
  const [expandATS, setExpandATS] = useState(false);

  // Job list
  const [jobs, setJobs] = useState<{ id: number; company: string; role: string; status: string; createdAt: string }[]>([]);
  const [showJobsList, setShowJobsList] = useState(false);
  const [jobsSearch, setJobsSearch] = useState('');
  const [jobsPage, setJobsPage] = useState(1);
  const [jobsTotalPages, setJobsTotalPages] = useState(1);
  const [jobsTotal, setJobsTotal] = useState(0);

  // Load token from storage
  useEffect(() => {
    chrome.storage.local.get(['authToken', 'autoScrapeEnabled'], (result) => {
      if (result.authToken) {
        setToken(result.authToken);
        setView('main');
      }
      if (result.autoScrapeEnabled) setAutoScrape(true);
    });
  }, []);

  // Listen for scraped data
  useEffect(() => {
    const listener = (message: { type: string; data: ScrapedJob }) => {
      if (message.type === 'JOB_SCRAPED') {
        setScrapedJob(message.data);
        chrome.storage.local.set({ lastScrapedJob: message.data });
      }
    };
    chrome.runtime.onMessage.addListener(listener);

    // Check storage
    chrome.storage.local.get('lastScrapedJob', (result) => {
      if (result.lastScrapedJob) setScrapedJob(result.lastScrapedJob);
    });

    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  // Get current tab
  useEffect(() => {
    chrome.runtime.sendMessage({ type: 'GET_CURRENT_TAB' }, (response) => {
      if (response?.tab) {
        setCurrentTab({ url: response.tab.url, title: response.tab.title });
      }
    });
  }, []);

  // Load profile
  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((json) => {
        if (json.success) {
          console.log('[App] Profile loaded:', json.data?.fullName);
          setProfile(json.data);
        } else {
          console.error('[App] Profile load failed:', json.error);
        }
      })
      .catch((err) => console.error('[App] Profile fetch error:', err));
  }, [token]);

  // Load jobs list
  const fetchJobs = useCallback(() => {
    if (!token) return;
    const params = new URLSearchParams({
      page: jobsPage.toString(),
      limit: '10',
      ...(jobsSearch && { search: jobsSearch }),
    });
    fetch(`${API_URL}/jobs?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data.jobs) {
          setJobs(json.data.jobs);
          setJobsTotal(json.data.pagination?.total || 0);
          setJobsTotalPages(json.data.pagination?.totalPages || 1);
        }
      })
      .catch((err) => console.error('[App] Jobs fetch error:', err));
  }, [token, jobsPage, jobsSearch]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const apiCall = useCallback(async (path: string, options?: RequestInit) => {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options?.headers,
      },
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error);
    return json.data;
  }, [token]);

  const login = async () => {
    setLoginError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const json = await res.json();
      if (json.success) {
        const t = json.data.token;
        setToken(t);
        chrome.storage.local.set({ authToken: t });
        setView('main');
      } else {
        setLoginError(json.error || 'Login failed');
      }
    } catch {
      setLoginError('Cannot connect to backend');
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setToken(null);
    chrome.storage.local.remove('authToken');
    setView('login');
  };

  const scrapeCurrentPage = () => {
    chrome.runtime.sendMessage({ type: 'REQUEST_SCRAPE' });
    setStatus('Scraping...');
    setTimeout(() => setStatus(''), 2000);
  };

  const toggleAutoScrape = () => {
    const newVal = !autoScrape;
    setAutoScrape(newVal);
    chrome.storage.local.set({ autoScrapeEnabled: newVal });
  };

  const saveJob = async () => {
    if (!scrapedJob) return;
    setLoading(true);
    try {
      const job = await apiCall('/jobs', {
        method: 'POST',
        body: JSON.stringify({
          company: scrapedJob.company || 'Unknown Company',
          role: scrapedJob.title || 'Unknown Role',
          location: scrapedJob.location,
          jobUrl: scrapedJob.url,
          jobDescription: scrapedJob.description,
          skills: (scrapedJob.skills || []).join(', '),
          platform: scrapedJob.platform,
        }),
      });
      setSavedJobId(job.id);
      setStatus('Job saved!');
    } catch (err) {
      setStatus('Failed to save');
    } finally {
      setLoading(false);
    }
  };

  const generateCoverLetter = async () => {
    if (!savedJobId) { setStatus('Save the job first'); return; }
    setGeneratingCL(true);
    try {
      const result = await apiCall(`/jobs/${savedJobId}/cover-letter`, {
        method: 'POST',
        body: JSON.stringify({ customInstructions }),
      });
      setCoverLetter(result.content);
      setCoverLetterPdf(`${API_URL}${result.pdfUrl}`);
      setStatus('Cover letter generated!');
    } catch (err) {
      setStatus('Generation failed');
    } finally {
      setGeneratingCL(false);
    }
  };

  const runAts = async () => {
    if (!savedJobId) { setStatus('Save the job first'); return; }
    setAnalyzingAts(true);
    setOptimizedPdfUrl(null);
    try {
      const result = await apiCall(`/jobs/${savedJobId}/ats`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAtsScore(result.score);
      setAtsAnalysisId(result.id);
      setAtsKeywords(result.keywordGaps || []);
      setAtsSuggestions(result.suggestions || []);
      setAtsBulletRewrites(result.bulletRewrites || []);
      setAtsScores({
        scoreKeywordMatch: result.scoreKeywordMatch || 0,
        scoreExperience: result.scoreExperience || 0,
        scoreEducation: result.scoreEducation || 0,
        scoreFormat: result.scoreFormat || 0,
        scoreActionVerbs: result.scoreActionVerbs || 0,
      });
      setOptimizedScores(null);
      // Reset selections
      setSelectedKeywords(new Set());
      setSelectedSuggestions(new Set());
      setSelectedRewrites(new Set());
      setStatus('ATS analysis complete! Select suggestions to add to your CV.');
    } catch (err) {
      setStatus('ATS analysis failed');
    } finally {
      setAnalyzingAts(false);
    }
  };

  const toggleKeyword = (i: number) => {
    setSelectedKeywords((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  };
  const toggleSuggestion = (i: number) => {
    setSelectedSuggestions((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  };
  const toggleRewrite = (i: number) => {
    setSelectedRewrites((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  };

  const selectAll = () => {
    setSelectedKeywords(new Set(atsKeywords.map((_, i) => i)));
    setSelectedSuggestions(new Set(atsSuggestions.map((_, i) => i)));
    setSelectedRewrites(new Set(atsBulletRewrites.map((_, i) => i)));
  };

  const totalSelected = selectedKeywords.size + selectedSuggestions.size + selectedRewrites.size;

  const createOptimizedCv = async () => {
    if (!savedJobId || !atsAnalysisId) return;
    if (totalSelected === 0) { setStatus('Select at least one suggestion to add'); return; }
    setCreatingCv(true);
    try {
      const result = await apiCall(`/jobs/${savedJobId}/ats/create-cv`, {
        method: 'POST',
        body: JSON.stringify({
          analysisId: atsAnalysisId,
          selectedKeywords: atsKeywords.filter((_, i) => selectedKeywords.has(i)),
          selectedSuggestions: atsSuggestions.filter((_, i) => selectedSuggestions.has(i)),
          selectedBulletRewrites: atsBulletRewrites.filter((_, i) => selectedRewrites.has(i)),
        }),
      });
      setOptimizedPdfUrl(`${API_URL}${result.optimizedPdfUrl}`);
      if (result.optimizedScore != null) {
        setOptimizedScores({
          optimizedScore: result.optimizedScore,
          optimizedScoreKeywordMatch: result.optimizedScoreKeywordMatch || 0,
          optimizedScoreExperience: result.optimizedScoreExperience || 0,
          optimizedScoreEducation: result.optimizedScoreEducation || 0,
          optimizedScoreFormat: result.optimizedScoreFormat || 0,
          optimizedScoreActionVerbs: result.optimizedScoreActionVerbs || 0,
        });
      }
      setStatus('Optimized CV created!');
    } catch (err) {
      setStatus('Failed to create optimized CV');
    } finally {
      setCreatingCv(false);
    }
  };

  const requestAutofill = async () => {
    if (!profile) { setStatus('No profile loaded'); return; }
    setScanningForm(true);
    setStatus('Scanning form fields...');
    setAutofillValues([]);
    setAutofillEmpty([]);

    try {
      // Step 1: Scan form fields from the page
      const scanResponse = await new Promise<{ fields: any[] }>((resolve) => {
        chrome.runtime.sendMessage({ type: 'SCAN_FORM_FIELDS' }, (response) => {
          resolve(response || { fields: [] });
        });
      });

      const fields = scanResponse.fields;
      if (!fields || fields.length === 0) {
        setStatus('No form fields found on this page');
        setScanningForm(false);
        return;
      }

      setStatus(`Found ${fields.length} fields. AI is generating values...`);

      // Step 2: Send to backend for AI generation
      const res = await fetch(`${API_URL}/autofill/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fields,
          jobDescription: scrapedJob?.description || '',
          pageUrl: currentTab.url || '',
          pageTitle: currentTab.title || '',
          jobId: savedJobId || undefined,
        }),
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      const { values, empty, sessionId } = json.data;
      setAutofillValues(values || []);
      setAutofillEmpty(empty || []);
      setAutofillSessionId(sessionId || null);
      setShowAutofillConfirm(true);
      setStatus(`Ready: ${(values || []).length} fields to fill, ${(empty || []).length} empty`);
    } catch (err) {
      setStatus('Autofill failed: ' + (err as Error).message);
    } finally {
      setScanningForm(false);
    }
  };

  const updateAutofillValue = (index: number, newValue: string) => {
    setAutofillValues(prev => prev.map(v =>
      v.index === index ? { ...v, value: newValue } : v
    ));
  };

  const confirmAutofill = async () => {
    setStatus('Filling form...');
    const fillValues = autofillValues.map((v) => ({ index: v.index, value: v.value }));

    const response = await new Promise<{ filled: string[]; failed: string[] }>((resolve) => {
      chrome.runtime.sendMessage({ type: 'FILL_FORM_VALUES', values: fillValues }, (res) => {
        resolve(res || { filled: [], failed: [] });
      });
    });

    // Confirm the session in the backend for learning
    if (autofillSessionId) {
      apiCall(`/autofill/confirm/${autofillSessionId}`, { method: 'POST' }).catch(() => {});
    }

    setShowAutofillConfirm(false);
    setStatus(`Filled ${response.filled.length} fields` + (response.failed.length > 0 ? `, ${response.failed.length} failed` : ''));
  };

  const captureScreenshot = async () => {
    setCapturingScreenshot(true);
    try {
      const response = await new Promise<{ dataUrl: string }>((resolve, reject) => {
        chrome.runtime.sendMessage({ type: 'CAPTURE_SCREENSHOT' }, (res) => {
          if (res && res.dataUrl) {
            resolve(res);
          } else {
            reject(new Error('No screenshot data'));
          }
        });
      });

      // Convert dataUrl to blob
      const blob = await fetch(response.dataUrl).then(r => r.blob());

      // Upload to backend
      const formData = new FormData();
      formData.append('screenshot', blob, 'screenshot.png');
      if (savedJobId) formData.append('jobId', savedJobId.toString());
      if (autofillSessionId) formData.append('autofillSessionId', autofillSessionId.toString());
      formData.append('pageUrl', currentTab.url || '');
      formData.append('pageTitle', currentTab.title || '');

      const uploadRes = await fetch(`${API_URL}/screenshots/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (uploadRes.ok) {
        setStatus('Screenshot captured!');
      } else {
        throw new Error('Upload failed');
      }
    } catch (err) {
      setStatus('Screenshot capture failed');
      console.error(err);
    } finally {
      setCapturingScreenshot(false);
    }
  };

  const fetchInsights = async () => {
    setLoadingInsights(true);
    try {
      const data = await apiCall('/autofill/insights');
      setInsights(data);
      setShowInsights(true);
    } catch {
      setStatus('Failed to load insights');
    } finally {
      setLoadingInsights(false);
    }
  };

  const newSession = () => {
    setScrapedJob(null);
    setSavedJobId(null);
    setStatus('');
    setCustomInstructions('');
    setCoverLetter('');
    setCoverLetterPdf('');
    setAtsScore(null);
    setAtsAnalysisId(null);
    setAtsKeywords([]);
    setAtsSuggestions([]);
    setAtsBulletRewrites([]);
    setSelectedKeywords(new Set());
    setSelectedSuggestions(new Set());
    setSelectedRewrites(new Set());
    setOptimizedPdfUrl(null);
    setAtsScores(null);
    setOptimizedScores(null);
    setAutofillValues([]);
    setAutofillEmpty([]);
    setAutofillSessionId(null);
    setShowAutofillConfirm(false);
    setExpandJD(false);
    setExpandCL(false);
    setExpandATS(false);
    chrome.storage.local.remove('lastScrapedJob');
    setStatus('New session started');
    setTimeout(() => setStatus(''), 2000);
  };

  const markSubmitted = async () => {
    if (!savedJobId) return;
    try {
      await apiCall(`/jobs/${savedJobId}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'Submitted' }),
      });
      setStatus('Marked as Submitted');
    } catch {
      setStatus('Failed to update status');
    }
  };

  // LOGIN VIEW
  if (view === 'login') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-4">
        <div className="w-full max-w-xs space-y-4">
          <h1 className="text-lg font-bold text-center">JOB Finder Assistant</h1>
          <p className="text-xs text-center text-muted-foreground">Enter your password</p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && login()}
            placeholder="Password"
            className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
          />
          {loginError && <p className="text-xs text-destructive">{loginError}</p>}
          <button
            onClick={login}
            disabled={loading}
            className="w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {loading ? 'Connecting...' : 'Sign In'}
          </button>
          <p className="text-[10px] text-center text-muted-foreground">
            First time? Use DEFAULT_PASSWORD from your .env — that login creates your account.
          </p>
        </div>
      </div>
    );
  }

  // MAIN VIEW
  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="text-sm font-bold">JOB Finder Assistant</span>
        <div className="flex items-center gap-2">
          <button onClick={newSession} className="text-xs text-primary hover:text-primary/80 font-medium">
            + New
          </button>
          <button onClick={logout} className="text-xs text-muted-foreground hover:text-foreground">
            Logout
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Status message */}
        {status && (
          <div className="rounded-md bg-primary/10 px-3 py-1.5 text-xs text-primary">
            {status}
          </div>
        )}

        {/* My Jobs List */}
        <Section
          title={`My Jobs (${jobsTotal})`}
          collapsed={!showJobsList}
          onToggle={() => setShowJobsList(!showJobsList)}
        >
          {showJobsList && (
            <div className="space-y-2">
              {/* Search */}
              <input
                type="text"
                placeholder="Search jobs..."
                value={jobsSearch}
                onChange={(e) => {
                  setJobsSearch(e.target.value);
                  setJobsPage(1); // Reset to page 1 on search
                }}
                className="w-full text-xs px-2 py-1.5 rounded border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary"
              />

              {/* Jobs List */}
              <div className="space-y-1">
                {jobs.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    {jobsSearch ? 'No matching jobs' : 'No jobs yet'}
                  </p>
                ) : (
                  jobs.map((job) => (
                    <div
                      key={job.id}
                      className="text-xs p-2 rounded border border-border hover:bg-muted/50 cursor-pointer transition-colors"
                      onClick={() => {
                        window.open(`http://localhost:3008/jobs/${job.id}`, '_blank');
                      }}
                    >
                      <div className="font-medium truncate">{job.company}</div>
                      <div className="text-muted-foreground text-[10px] truncate">{job.role}</div>
                      <div className="flex items-center justify-between mt-1">
                        <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] ${
                          job.status === 'Hired' || job.status === 'Offer'
                            ? 'bg-success/20 text-success'
                            : job.status === 'Rejected'
                            ? 'bg-destructive/20 text-destructive'
                            : job.status === 'Interview' || job.status === 'Final Round'
                            ? 'bg-warning/20 text-warning'
                            : 'bg-secondary/50 text-secondary-foreground'
                        }`}>
                          {job.status}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {new Date(job.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Pagination */}
              {jobsTotalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <button
                    onClick={() => setJobsPage(p => Math.max(1, p - 1))}
                    disabled={jobsPage === 1}
                    className="text-[10px] px-2 py-1 rounded border border-border disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted/50 transition-colors"
                  >
                    ← Prev
                  </button>
                  <span className="text-[10px] text-muted-foreground">
                    Page {jobsPage} of {jobsTotalPages}
                  </span>
                  <button
                    onClick={() => setJobsPage(p => Math.min(jobsTotalPages, p + 1))}
                    disabled={jobsPage === jobsTotalPages}
                    className="text-[10px] px-2 py-1 rounded border border-border disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted/50 transition-colors"
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          )}
        </Section>

        {/* Scrape Section */}
        <Section title="Job Scraping">
          <div className="space-y-2">
            <button onClick={scrapeCurrentPage} className="btn-primary w-full">
              Scrape Current Page
            </button>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">Auto-scrape</span>
              <button
                onClick={toggleAutoScrape}
                className={`relative h-5 w-9 rounded-full transition-colors ${autoScrape ? 'bg-primary' : 'bg-muted'}`}
              >
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${autoScrape ? 'left-[18px]' : 'left-0.5'}`} />
              </button>
            </div>
          </div>
        </Section>

        {/* Job Info */}
        {scrapedJob && (
          <Section title="Job Info">
            <div className="space-y-1.5 text-xs">
              <div><span className="text-muted-foreground">Company:</span> <span className="font-medium">{scrapedJob.company || '—'}</span></div>
              <div><span className="text-muted-foreground">Role:</span> <span className="font-medium">{scrapedJob.title || '—'}</span></div>
              <div><span className="text-muted-foreground">Location:</span> <span>{scrapedJob.location || '—'}</span></div>
              <div><span className="text-muted-foreground">Platform:</span> <span>{scrapedJob.platform || '—'}</span></div>

              {/* JD preview */}
              <button onClick={() => setExpandJD(!expandJD)} className="text-primary text-xs mt-1">
                {expandJD ? 'Hide' : 'Show'} Job Description
              </button>
              {expandJD && (
                <div className="max-h-40 overflow-y-auto rounded bg-muted/50 p-2 text-xs whitespace-pre-wrap">
                  {scrapedJob.description || 'No description scraped'}
                </div>
              )}

              {/* Skills */}
              {scrapedJob.skills && scrapedJob.skills.length > 0 && (
                <div className="mt-2">
                  <span className="text-muted-foreground">Skills:</span>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {scrapedJob.skills.map((skill, i) => (
                      <span key={i} className="inline-block rounded bg-primary/10 text-primary px-1.5 py-0.5 text-[10px] font-medium">
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </Section>
        )}

        {/* Action Buttons */}
        <Section title="Actions">
          <div className="grid grid-cols-2 gap-2">
            <button onClick={saveJob} disabled={!scrapedJob || loading} className="btn-primary text-xs">
              Save Job
            </button>
            <button onClick={requestAutofill} disabled={scanningForm} className="btn-secondary text-xs">
              {scanningForm ? 'Scanning...' : 'Autofill'}
            </button>
            <button onClick={generateCoverLetter} disabled={!savedJobId || generatingCL} className="btn-primary text-xs">
              {generatingCL ? 'Generating...' : 'Cover Letter'}
            </button>
            <button onClick={markSubmitted} disabled={!savedJobId} className="btn-secondary text-xs">
              Mark Submitted
            </button>
          </div>
          <div className="flex gap-2 mt-2">
            <button
              onClick={captureScreenshot}
              disabled={capturingScreenshot}
              className="btn-secondary flex-1 text-xs"
            >
              {capturingScreenshot ? 'Capturing...' : '📸 Screenshot'}
            </button>
            <button
              onClick={fetchInsights}
              disabled={loadingInsights}
              className="btn-secondary flex-1 text-xs"
            >
              {loadingInsights ? 'Loading...' : 'Insights'}
            </button>
          </div>
        </Section>

        {/* Autofill Preview */}
        {showAutofillConfirm && (
          <Section title="Autofill Preview">
            <div className="space-y-2">
              {/* Fields with values - now editable */}
              {autofillValues.length > 0 && (
                <div>
                  <p className="text-[10px] font-medium text-muted-foreground mb-1">
                    {autofillValues.length} field{autofillValues.length !== 1 ? 's' : ''} to fill (editable):
                  </p>
                  <div className="rounded bg-muted/50 p-2 space-y-2 max-h-64 overflow-y-auto">
                    {autofillValues.map((item, i) => (
                      <div key={i} className="space-y-1">
                        <label className="text-[10px] text-muted-foreground block">{item.fieldLabel}</label>
                        <input
                          type="text"
                          value={item.value}
                          onChange={(e) => updateAutofillValue(item.index, e.target.value)}
                          className="w-full rounded border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Empty / unfillable fields */}
              {autofillEmpty.length > 0 && (
                <div>
                  <p className="text-[10px] font-medium text-destructive mb-1">
                    {autofillEmpty.length} field{autofillEmpty.length !== 1 ? 's' : ''} could not be filled:
                  </p>
                  <div className="rounded bg-destructive/10 border border-destructive/20 p-2 space-y-1 max-h-32 overflow-y-auto">
                    {autofillEmpty.map((item, i) => (
                      <div key={i} className="text-xs">
                        <span className="text-destructive font-medium">{item.fieldLabel}</span>
                        <span className="text-muted-foreground ml-1">— {item.reason}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <button onClick={confirmAutofill} disabled={autofillValues.length === 0} className="btn-primary text-xs flex-1">
                    Confirm Fill ({autofillValues.length})
                  </button>
                  <button onClick={() => setShowAutofillConfirm(false)} className="btn-secondary text-xs flex-1">
                    Cancel
                  </button>
                </div>
                <button
                  onClick={captureScreenshot}
                  disabled={capturingScreenshot}
                  className="btn-secondary text-xs w-full"
                >
                  {capturingScreenshot ? 'Capturing...' : '📸 Capture Screenshot'}
                </button>
              </div>
            </div>
          </Section>
        )}

        {/* Autofill Insights */}
        {showInsights && insights && (
          <Section title="Autofill Insights" collapsed={false} onToggle={() => setShowInsights(false)}>
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Total sessions:</span>
                <span className="font-medium">{insights.totalSessions}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Avg fill rate:</span>
                <span className={`font-medium ${insights.avgFillRate >= 80 ? 'text-success' : insights.avgFillRate >= 50 ? 'text-warning' : 'text-destructive'}`}>
                  {insights.avgFillRate}%
                </span>
              </div>

              {insights.missingFields.length > 0 && (
                <div>
                  <p className="text-[10px] font-medium text-destructive mb-1">
                    Commonly missing fields:
                  </p>
                  <div className="rounded bg-destructive/10 border border-destructive/20 p-2 space-y-1.5 max-h-48 overflow-y-auto">
                    {insights.missingFields.map((f, i) => (
                      <div key={i} className="text-xs">
                        <div className="flex justify-between">
                          <span className="font-medium text-destructive">{f.fieldLabel}</span>
                          <span className="text-muted-foreground">{f.percentage}%</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground">{f.commonReason}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">
                    Update your profile to fill these automatically next time.
                  </p>
                </div>
              )}

              {insights.missingFields.length === 0 && insights.totalSessions > 0 && (
                <p className="text-xs text-success">All fields covered across sessions!</p>
              )}

              {insights.totalSessions === 0 && (
                <p className="text-xs text-muted-foreground">No autofill sessions yet. Use Autofill to start learning.</p>
              )}
            </div>
          </Section>
        )}

        {/* Cover Letter Section */}
        {(savedJobId || coverLetter) && (
          <Section title="Cover Letter" collapsed={!expandCL} onToggle={() => setExpandCL(!expandCL)}>
            {expandCL && (
              <div className="space-y-2">
                <textarea
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="Custom instructions (optional)..."
                  className="w-full rounded-md border border-input bg-transparent px-2 py-1.5 text-xs min-h-[60px] focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <button onClick={generateCoverLetter} disabled={generatingCL} className="btn-primary w-full text-xs">
                  {generatingCL ? 'Generating...' : 'Generate Cover Letter'}
                </button>
                {coverLetter && (
                  <>
                    <div className="max-h-60 overflow-y-auto rounded bg-muted/50 p-2 text-xs whitespace-pre-wrap">
                      {coverLetter}
                    </div>
                    {coverLetterPdf && (
                      <a href={coverLetterPdf} target="_blank" rel="noopener noreferrer" className="block">
                        <button className="btn-secondary w-full text-xs">Download PDF</button>
                      </a>
                    )}
                  </>
                )}
              </div>
            )}
          </Section>
        )}

        {/* ATS Section */}
        {(savedJobId || atsScore !== null) && (
          <Section title="ATS Analysis" collapsed={!expandATS} onToggle={() => setExpandATS(!expandATS)}>
            {expandATS && (
              <div className="space-y-2">
                <button onClick={runAts} disabled={analyzingAts} className="btn-primary w-full text-xs">
                  {analyzingAts ? 'Analyzing...' : 'Run ATS Analysis'}
                </button>
                {atsScore !== null && (
                  <div className="space-y-3">
                    {/* Original Score */}
                    <div className="text-center">
                      <span className={`text-2xl font-bold ${atsScore >= 70 ? 'text-success' : atsScore >= 50 ? 'text-warning' : 'text-destructive'}`}>
                        {atsScore}%
                      </span>
                      <p className="text-xs text-muted-foreground">Original ATS Score</p>
                    </div>

                    {/* Criteria Breakdown */}
                    {atsScores && (
                      <div className="rounded border border-border p-2 space-y-1.5">
                        <p className="text-[10px] font-medium text-muted-foreground mb-1">Score Breakdown</p>
                        {[
                          { label: 'Keywords', weight: '40%', score: atsScores.scoreKeywordMatch, optScore: optimizedScores?.optimizedScoreKeywordMatch },
                          { label: 'Experience', weight: '25%', score: atsScores.scoreExperience, optScore: optimizedScores?.optimizedScoreExperience },
                          { label: 'Education', weight: '15%', score: atsScores.scoreEducation, optScore: optimizedScores?.optimizedScoreEducation },
                          { label: 'Format', weight: '10%', score: atsScores.scoreFormat, optScore: optimizedScores?.optimizedScoreFormat },
                          { label: 'Action Verbs', weight: '10%', score: atsScores.scoreActionVerbs, optScore: optimizedScores?.optimizedScoreActionVerbs },
                        ].map((c) => (
                          <div key={c.label} className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-muted-foreground">{c.label} <span className="opacity-60">({c.weight})</span></span>
                              <span className="font-medium">
                                {c.score}
                                {c.optScore != null && (
                                  <span className={c.optScore > c.score ? 'text-success ml-1' : c.optScore < c.score ? 'text-destructive ml-1' : 'text-muted-foreground ml-1'}>
                                    → {c.optScore}
                                  </span>
                                )}
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-muted overflow-hidden flex">
                              <div
                                className={`h-full rounded-full transition-all ${c.score >= 70 ? 'bg-green-500' : c.score >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                style={{ width: `${c.score}%` }}
                              />
                              {c.optScore != null && c.optScore > c.score && (
                                <div
                                  className="h-full rounded-r-full bg-green-500/40"
                                  style={{ width: `${c.optScore - c.score}%` }}
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Optimized Score Comparison */}
                    {optimizedScores && (
                      <div className="rounded border border-green-500/30 bg-green-500/5 p-2 text-center">
                        <div className="flex items-center justify-center gap-3">
                          <div>
                            <span className={`text-lg font-bold ${atsScore >= 70 ? 'text-success' : atsScore >= 50 ? 'text-warning' : 'text-destructive'}`}>{atsScore}%</span>
                            <p className="text-[9px] text-muted-foreground">Original</p>
                          </div>
                          <span className="text-muted-foreground">→</span>
                          <div>
                            <span className={`text-lg font-bold ${optimizedScores.optimizedScore >= 70 ? 'text-success' : optimizedScores.optimizedScore >= 50 ? 'text-warning' : 'text-destructive'}`}>{optimizedScores.optimizedScore}%</span>
                            <p className="text-[9px] text-muted-foreground">Optimized</p>
                          </div>
                          {optimizedScores.optimizedScore > atsScore && (
                            <span className="text-xs font-bold text-success">+{optimizedScores.optimizedScore - atsScore}</span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Select All */}
                    {!optimizedPdfUrl && (
                      <button onClick={selectAll} className="text-primary text-[10px] underline">
                        Select All ({atsKeywords.length + atsSuggestions.length + atsBulletRewrites.length})
                      </button>
                    )}

                    {/* Missing Keywords — clickable to add */}
                    {atsKeywords.length > 0 && (
                      <div>
                        <p className="text-xs font-medium mb-1">Missing Keywords — click to add:</p>
                        <div className="flex flex-wrap gap-1">
                          {atsKeywords.map((kw, i) => (
                            <button
                              key={i}
                              onClick={() => toggleKeyword(i)}
                              className={`rounded px-1.5 py-0.5 text-[10px] transition-colors ${
                                selectedKeywords.has(i)
                                  ? 'bg-primary text-primary-foreground'
                                  : 'bg-destructive/20 text-destructive hover:bg-destructive/30'
                              }`}
                            >
                              {selectedKeywords.has(i) ? '✓ ' : '+ '}{kw}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Suggestions — clickable to add */}
                    {atsSuggestions.length > 0 && (
                      <div>
                        <p className="text-xs font-medium mb-1">Suggestions — click to add:</p>
                        <ul className="space-y-1">
                          {atsSuggestions.map((s, i) => (
                            <li
                              key={i}
                              onClick={() => toggleSuggestion(i)}
                              className={`flex items-start gap-1.5 text-xs cursor-pointer rounded p-1 transition-colors ${
                                selectedSuggestions.has(i) ? 'bg-primary/10' : 'hover:bg-muted/50'
                              }`}
                            >
                              <span className={`mt-0.5 shrink-0 ${selectedSuggestions.has(i) ? 'text-primary' : 'text-muted-foreground'}`}>
                                {selectedSuggestions.has(i) ? '✓' : '+'}
                              </span>
                              <span>{s}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Bullet Rewrites — clickable to add */}
                    {atsBulletRewrites.length > 0 && (
                      <div>
                        <p className="text-xs font-medium mb-1">Bullet Rewrites — click to add:</p>
                        <div className="space-y-2">
                          {atsBulletRewrites.map((br, i) => (
                            <div
                              key={i}
                              onClick={() => toggleRewrite(i)}
                              className={`rounded border p-2 space-y-1 cursor-pointer transition-colors ${
                                selectedRewrites.has(i) ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/30'
                              }`}
                            >
                              <div className="flex items-center gap-1">
                                <span className={`text-[10px] shrink-0 ${selectedRewrites.has(i) ? 'text-primary' : 'text-muted-foreground'}`}>
                                  {selectedRewrites.has(i) ? '✓' : '+'}
                                </span>
                                <span className="text-[10px] line-through text-muted-foreground">{br.original}</span>
                              </div>
                              <div className="text-[10px] text-success ml-3">{br.rewritten}</div>
                              <div className="text-[9px] text-muted-foreground italic ml-3">{br.reason}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Create CV Button */}
                    {!optimizedPdfUrl && (
                      <button
                        onClick={createOptimizedCv}
                        disabled={creatingCv || totalSelected === 0}
                        className="btn-primary w-full text-xs"
                      >
                        {creatingCv ? 'Creating Optimized CV...' : `Create Optimized CV (${totalSelected} selected)`}
                      </button>
                    )}

                    {/* Download Optimized CV */}
                    {optimizedPdfUrl && (
                      <a href={optimizedPdfUrl} target="_blank" rel="noopener noreferrer" className="block">
                        <button className="btn-primary w-full text-xs">
                          Download Optimized CV
                        </button>
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}
          </Section>
        )}
      </div>

      <style>{`
        .btn-primary {
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 0.375rem;
          background: var(--color-primary);
          color: var(--color-primary-foreground);
          padding: 0.375rem 0.75rem;
          font-weight: 500;
          transition: opacity 0.15s;
        }
        .btn-primary:hover { opacity: 0.9; }
        .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
        .btn-secondary {
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 0.375rem;
          background: var(--color-secondary);
          color: var(--color-secondary-foreground);
          padding: 0.375rem 0.75rem;
          font-weight: 500;
          transition: opacity 0.15s;
        }
        .btn-secondary:hover { opacity: 0.9; }
        .btn-secondary:disabled { opacity: 0.5; cursor: not-allowed; }
      `}</style>
    </div>
  );
}

// Collapsible section component
function Section({
  title,
  children,
  collapsed,
  onToggle,
}: {
  title: string;
  children: React.ReactNode;
  collapsed?: boolean;
  onToggle?: () => void;
}) {
  return (
    <div className="rounded-lg border border-border bg-card">
      <div
        className={`flex items-center justify-between px-3 py-2 ${onToggle ? 'cursor-pointer' : ''}`}
        onClick={onToggle}
      >
        <h3 className="text-xs font-semibold">{title}</h3>
        {onToggle && (
          <span className="text-xs text-muted-foreground">{collapsed === false ? '▾' : '▸'}</span>
        )}
      </div>
      {collapsed !== true && <div className="px-3 pb-3">{children}</div>}
    </div>
  );
}
