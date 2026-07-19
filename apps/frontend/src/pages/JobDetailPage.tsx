import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api, { API_URL } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowLeft, FileText, BarChart3, Download, Loader2, CheckCircle2, ExternalLink, Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import { ActivityLog, Screenshot } from '@job-finder-assistant/shared';
import { ActivityTimeline } from '@/components/ActivityTimeline';
import { ScreenshotGallery } from '@/components/ScreenshotGallery';

interface AutofillEntry {
  id: number;
  fieldLabel: string;
  fieldType: string;
  filledValue: string;
  wasEmpty: boolean;
  emptyReason: string;
}

interface AutofillSession {
  id: number;
  pageUrl: string;
  pageTitle: string;
  totalFields: number;
  filledCount: number;
  emptyCount: number;
  confirmed: boolean;
  createdAt: string;
  entries: AutofillEntry[];
}

interface Job {
  id: number;
  company: string;
  role: string;
  location: string;
  jobUrl: string;
  jobDescription: string;
  platform: string;
  status: string;
  notes: string;
  createdAt: string;
  coverLetters: CoverLetter[];
  atsAnalyses: AtsAnalysis[];
  autofillSessions: AutofillSession[];
}

interface CoverLetter {
  id: number;
  content: string;
  pdfPath: string | null;
  customInstructions: string;
  createdAt: string;
}

interface AtsAnalysis {
  id: number;
  score: number;
  keywordGaps: string;
  suggestions: string;
  bulletRewrites: string;
  latexDiff: string;
  optimizedPdfPath: string;
  createdAt: string;
}

export function JobDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'details' | 'cover' | 'ats' | 'autofill' | 'screenshots'>('details');
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [screenshots, setScreenshots] = useState<Screenshot[]>([]);
  const [expandedSession, setExpandedSession] = useState<number | null>(null);
  const [customInstructions, setCustomInstructions] = useState('');
  const [generatingCL, setGeneratingCL] = useState(false);
  const [analyzingAts, setAnalyzingAts] = useState(false);
  const [creatingCv, setCreatingCv] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [savingDesc, setSavingDesc] = useState(false);
  const [selectedKeywords, setSelectedKeywords] = useState<Set<number>>(new Set());
  const [selectedSuggestions, setSelectedSuggestions] = useState<Set<number>>(new Set());
  const [selectedRewrites, setSelectedRewrites] = useState<Set<number>>(new Set());

  const fetchJob = async () => {
    try {
      const res = await api.get(`/jobs/${id}`);
      setJob(res.data.data);
    } catch {
      toast.error('Failed to load job');
    } finally {
      setLoading(false);
    }
  };

  const fetchActivityLogs = async () => {
    try {
      const res = await api.get(`/activity-logs/job/${id}`);
      setActivityLogs(res.data.data);
    } catch {
      console.error('Failed to load activity logs');
    }
  };

  const fetchScreenshots = async () => {
    try {
      const res = await api.get(`/screenshots/job/${id}`);
      setScreenshots(res.data.data);
    } catch {
      console.error('Failed to load screenshots');
    }
  };

  useEffect(() => {
    fetchJob();
    fetchActivityLogs();
    fetchScreenshots();
  }, [id]);

  const updateStatus = async (status: string) => {
    try {
      await api.put(`/jobs/${id}/status`, { status });
      fetchJob();
      toast.success(`Status updated to ${status}`);
    } catch {
      toast.error('Failed to update status');
    }
  };

  const saveDescription = async () => {
    setSavingDesc(true);
    try {
      await api.put(`/jobs/${id}`, { jobDescription: descDraft });
      fetchJob();
      setEditingDesc(false);
      toast.success('Job description saved');
    } catch {
      toast.error('Failed to save description');
    } finally {
      setSavingDesc(false);
    }
  };

  const generateCoverLetter = async () => {
    setGeneratingCL(true);
    try {
      await api.post(`/jobs/${id}/cover-letter`, { customInstructions });
      fetchJob();
      toast.success('Cover letter generated!');
      setActiveTab('cover');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Generation failed';
      toast.error(msg);
    } finally {
      setGeneratingCL(false);
    }
  };

  const runAtsAnalysis = async () => {
    setAnalyzingAts(true);
    try {
      await api.post(`/jobs/${id}/ats`, {});
      fetchJob();
      setSelectedKeywords(new Set());
      setSelectedSuggestions(new Set());
      setSelectedRewrites(new Set());
      toast.success('ATS analysis complete! Select suggestions to add to your CV.');
      setActiveTab('ats');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Analysis failed';
      toast.error(msg);
    } finally {
      setAnalyzingAts(false);
    }
  };

  const createOptimizedCv = async () => {
    if (!latestAts) return;
    const kws = (parseJSON(latestAts.keywordGaps) as string[]);
    const sugs = (parseJSON(latestAts.suggestions) as string[]);
    const brs = (parseJSON(latestAts.bulletRewrites) as { original: string; rewritten: string; reason: string }[]);
    const total = selectedKeywords.size + selectedSuggestions.size + selectedRewrites.size;
    if (total === 0) { toast.error('Select at least one suggestion to add'); return; }
    setCreatingCv(true);
    try {
      await api.post(`/jobs/${id}/ats/create-cv`, {
        analysisId: latestAts.id,
        selectedKeywords: kws.filter((_, i) => selectedKeywords.has(i)),
        selectedSuggestions: sugs.filter((_, i) => selectedSuggestions.has(i)),
        selectedBulletRewrites: brs.filter((_, i) => selectedRewrites.has(i)),
      });
      fetchJob();
      toast.success('Optimized CV created!');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Failed to create CV';
      toast.error(msg);
    } finally {
      setCreatingCv(false);
    }
  };

  const toggleSet = (setter: React.Dispatch<React.SetStateAction<Set<number>>>, i: number) => {
    setter((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  };

  if (loading) {
    return <div className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-64 w-full" /></div>;
  }

  if (!job) {
    return <div className="text-center py-12"><p>Job not found</p></div>;
  }

  const latestCL = job.coverLetters[0];
  const latestAts = job.atsAnalyses[0];

  const parseJSON = (str: string): unknown[] => {
    try { return JSON.parse(str); } catch { return []; }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{job.role}</h1>
          <p className="text-muted-foreground">{job.company} {job.location && `· ${job.location}`}</p>
        </div>
        <div className="flex gap-2">
          {job.status !== 'Submitted' && (
            <Button variant="outline" onClick={() => updateStatus('Submitted')}>
              <CheckCircle2 className="mr-2 h-4 w-4" />
              Mark as Submitted
            </Button>
          )}
          {job.jobUrl && (
            <a href={job.jobUrl} target="_blank" rel="noopener noreferrer">
              <Button variant="outline"><ExternalLink className="mr-2 h-4 w-4" />View Job</Button>
            </a>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border overflow-x-auto">
        {(['details', 'cover', 'ats', 'autofill', 'screenshots'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === tab
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab === 'details' ? 'Details' : tab === 'cover' ? 'Cover Letter' : tab === 'ats' ? 'ATS Analysis' : tab === 'autofill' ? `Form Fill${job.autofillSessions?.length ? ` (${job.autofillSessions.length})` : ''}` : `Screenshots${screenshots.length ? ` (${screenshots.length})` : ''}`}
          </button>
        ))}
      </div>

      {/* Details Tab */}
      {activeTab === 'details' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Job Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Status</span><Badge variant={job.status === 'Submitted' ? 'success' : job.status === 'In Progress' ? 'warning' : 'secondary'}>{job.status}</Badge></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Platform</span><span>{job.platform || '—'}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Location</span><span>{job.location || '—'}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Added</span><span>{new Date(job.createdAt).toLocaleDateString()}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Cover Letters</span><span>{job.coverLetters.length}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">ATS Analyses</span><span>{job.atsAnalyses.length}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Screenshots</span><span>{screenshots.length}</span></div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Job Description</CardTitle>
                  {!editingDesc && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setDescDraft(job.jobDescription || ''); setEditingDesc(true); }}
                    >
                      {job.jobDescription ? 'Edit' : 'Add Description'}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {editingDesc ? (
                  <div className="space-y-3">
                    <Textarea
                      placeholder="Paste the full job description here..."
                      value={descDraft}
                      onChange={(e) => setDescDraft(e.target.value)}
                      rows={12}
                    />
                    <div className="flex gap-2">
                      <Button onClick={saveDescription} disabled={savingDesc}>
                        {savingDesc ? 'Saving...' : 'Save Description'}
                      </Button>
                      <Button variant="ghost" onClick={() => setEditingDesc(false)}>Cancel</Button>
                    </div>
                  </div>
                ) : job.jobDescription ? (
                  <div className="max-h-96 overflow-y-auto whitespace-pre-wrap text-sm text-muted-foreground">
                    {job.jobDescription}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No description yet. Click "Add Description" to paste it manually, or use the Chrome extension to scrape it.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Activity Logs */}
          <Card>
            <CardHeader>
              <CardTitle>Activity History</CardTitle>
              <CardDescription>Timeline of all actions related to this job</CardDescription>
            </CardHeader>
            <CardContent>
              <ActivityTimeline logs={activityLogs} />
            </CardContent>
          </Card>
        </div>
      )}

      {/* Cover Letter Tab */}
      {activeTab === 'cover' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Generate Cover Letter</CardTitle>
              <CardDescription>AI will generate a human-sounding cover letter tailored to this job</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                placeholder="Optional custom instructions (e.g., 'Emphasize my leadership experience', 'Mention my remote work preference')..."
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                rows={3}
              />
              <Button onClick={generateCoverLetter} disabled={generatingCL}>
                {generatingCL ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Generating...</> : 'Generate Cover Letter'}
              </Button>
            </CardContent>
          </Card>

          {latestCL && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Latest Cover Letter</CardTitle>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(latestCL.content); toast.success('Copied!'); }}>
                      <Copy className="mr-2 h-3 w-3" />Copy
                    </Button>
                    {latestCL.pdfPath && (
                      <a href={`${API_URL}/downloads/${latestCL.pdfPath}`} target="_blank" rel="noopener noreferrer">
                        <Button variant="outline" size="sm"><Download className="mr-2 h-3 w-3" />Download PDF</Button>
                      </a>
                    )}
                  </div>
                </div>
                <CardDescription>Generated {new Date(latestCL.createdAt).toLocaleString()}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="whitespace-pre-wrap rounded-lg bg-muted/50 p-4 text-sm">
                  {latestCL.content}
                </div>
              </CardContent>
            </Card>
          )}

          {job.coverLetters.length > 1 && (
            <Card>
              <CardHeader><CardTitle>History ({job.coverLetters.length})</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {job.coverLetters.slice(1).map((cl) => (
                  <div key={cl.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                    <span className="text-muted-foreground">{new Date(cl.createdAt).toLocaleString()}</span>
                    <div className="flex gap-2">
                      {cl.pdfPath && (
                        <a href={`${API_URL}/downloads/${cl.pdfPath}`} target="_blank" rel="noopener noreferrer">
                          <Button variant="ghost" size="sm"><Download className="h-3 w-3" /></Button>
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ATS Tab */}
      {activeTab === 'ats' && (() => {
        const kws = latestAts ? (parseJSON(latestAts.keywordGaps) as string[]) : [];
        const sugs = latestAts ? (parseJSON(latestAts.suggestions) as string[]) : [];
        const brs = latestAts ? (parseJSON(latestAts.bulletRewrites) as { original: string; rewritten: string; reason: string }[]) : [];
        const hasOptimizedCv = latestAts && !!latestAts.optimizedPdfPath;
        const totalSelected = selectedKeywords.size + selectedSuggestions.size + selectedRewrites.size;

        const selectAllItems = () => {
          setSelectedKeywords(new Set(kws.map((_, i) => i)));
          setSelectedSuggestions(new Set(sugs.map((_, i) => i)));
          setSelectedRewrites(new Set(brs.map((_, i) => i)));
        };

        return (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><BarChart3 className="h-5 w-5" /> ATS Analysis</CardTitle>
                <CardDescription>Analyze your CV against this job description, then select suggestions to create an optimized CV</CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={runAtsAnalysis} disabled={analyzingAts}>
                  {analyzingAts ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Analyzing...</> : 'Run ATS Analysis'}
                </Button>
              </CardContent>
            </Card>

            {latestAts && (
              <>
                {/* Score Row */}
                <div className="grid gap-4 md:grid-cols-3">
                  <Card>
                    <CardContent className="pt-6 text-center">
                      <div className={`text-4xl font-bold ${latestAts.score >= 70 ? 'text-success' : latestAts.score >= 50 ? 'text-warning' : 'text-destructive'}`}>
                        {latestAts.score}%
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">ATS Score</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-6 text-center">
                      <div className="text-4xl font-bold">{kws.length}</div>
                      <p className="text-sm text-muted-foreground mt-1">Missing Keywords</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-6 text-center">
                      <div className="text-4xl font-bold">{sugs.length + brs.length}</div>
                      <p className="text-sm text-muted-foreground mt-1">Suggestions</p>
                    </CardContent>
                  </Card>
                </div>

                {/* Download if already created */}
                {hasOptimizedCv && (
                  <Card>
                    <CardContent className="pt-6 flex items-center justify-between">
                      <div>
                        <p className="font-medium">Optimized CV Ready</p>
                        <p className="text-sm text-muted-foreground">ATS-optimized version for this job</p>
                      </div>
                      <a href={`${API_URL}/downloads/${latestAts.optimizedPdfPath}`} target="_blank" rel="noopener noreferrer">
                        <Button size="lg">
                          <Download className="mr-2 h-4 w-4" /> Download CV
                        </Button>
                      </a>
                    </CardContent>
                  </Card>
                )}

                {/* Select All + Create CV controls */}
                {!hasOptimizedCv && (
                  <div className="flex items-center justify-between">
                    <Button variant="ghost" size="sm" onClick={selectAllItems}>
                      Select All ({kws.length + sugs.length + brs.length})
                    </Button>
                    <Button onClick={createOptimizedCv} disabled={creatingCv || totalSelected === 0}>
                      {creatingCv ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating CV...</> : `Create Optimized CV (${totalSelected} selected)`}
                    </Button>
                  </div>
                )}

                {/* Missing Keywords — clickable */}
                <Card>
                  <CardHeader><CardTitle>Missing Keywords — click to add</CardTitle></CardHeader>
                  <CardContent>
                    <div className="flex flex-wrap gap-2">
                      {kws.map((kw, i) => (
                        <Badge
                          key={i}
                          variant={selectedKeywords.has(i) || hasOptimizedCv ? 'default' : 'destructive'}
                          className={`cursor-pointer transition-colors ${selectedKeywords.has(i) ? 'bg-primary' : ''} ${hasOptimizedCv ? 'cursor-default' : ''}`}
                          onClick={() => !hasOptimizedCv && toggleSet(setSelectedKeywords, i)}
                        >
                          {(selectedKeywords.has(i) || hasOptimizedCv) ? '✓ ' : '+ '}{kw}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Suggestions — clickable */}
                <Card>
                  <CardHeader><CardTitle>Suggestions — click to add</CardTitle></CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm">
                      {sugs.map((s, i) => (
                        <li
                          key={i}
                          onClick={() => !hasOptimizedCv && toggleSet(setSelectedSuggestions, i)}
                          className={`flex gap-2 p-2 rounded-lg transition-colors ${hasOptimizedCv ? '' : 'cursor-pointer hover:bg-muted/50'} ${selectedSuggestions.has(i) ? 'bg-primary/10' : ''}`}
                        >
                          <span className={`mt-0.5 shrink-0 ${selectedSuggestions.has(i) || hasOptimizedCv ? 'text-primary' : 'text-muted-foreground'}`}>
                            {(selectedSuggestions.has(i) || hasOptimizedCv) ? <CheckCircle2 className="h-4 w-4" /> : <span className="inline-block w-4 h-4 text-center">+</span>}
                          </span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>

                {/* Bullet Rewrites — clickable */}
                <Card>
                  <CardHeader><CardTitle>Bullet Rewrites — click to add</CardTitle></CardHeader>
                  <CardContent className="space-y-4">
                    {brs.map((br, i) => (
                      <div
                        key={i}
                        onClick={() => !hasOptimizedCv && toggleSet(setSelectedRewrites, i)}
                        className={`rounded-lg border p-4 space-y-2 text-sm transition-colors ${hasOptimizedCv ? '' : 'cursor-pointer hover:bg-muted/30'} ${selectedRewrites.has(i) ? 'border-primary bg-primary/5' : 'border-border'}`}
                      >
                        <div className="flex items-start gap-2">
                          <span className={`mt-0.5 shrink-0 text-sm ${selectedRewrites.has(i) || hasOptimizedCv ? 'text-primary' : 'text-muted-foreground'}`}>
                            {(selectedRewrites.has(i) || hasOptimizedCv) ? '✓' : '+'}
                          </span>
                          <div className="space-y-1 flex-1">
                            <div><span className="font-medium text-destructive line-through">Original:</span> <span className="text-muted-foreground line-through">{br.original}</span></div>
                            <div><span className="font-medium text-success">Optimized:</span> <span>{br.rewritten}</span></div>
                            <div className="text-xs text-muted-foreground">{br.reason}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                {/* Bottom Create CV button */}
                {!hasOptimizedCv && (
                  <div className="flex justify-end">
                    <Button onClick={createOptimizedCv} disabled={creatingCv || totalSelected === 0} size="lg">
                      {creatingCv ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Creating CV...</> : `Create Optimized CV (${totalSelected} selected)`}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })()}

      {/* Form Fill Tab */}
      {activeTab === 'autofill' && (
        <div className="space-y-4">
          {(!job.autofillSessions || job.autofillSessions.length === 0) ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <FileText className="mb-4 h-12 w-12 text-muted-foreground" />
                <p className="text-lg font-medium">No form fill data yet</p>
                <p className="text-sm text-muted-foreground">
                  Use the Chrome extension to autofill application forms — filled fields will appear here
                </p>
              </CardContent>
            </Card>
          ) : (
            job.autofillSessions.map((session) => (
              <Card key={session.id}>
                <CardHeader
                  className="cursor-pointer py-3"
                  onClick={() => setExpandedSession(expandedSession === session.id ? null : session.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <CardTitle className="text-sm font-medium">
                        {new Date(session.createdAt).toLocaleString()}
                      </CardTitle>
                      {session.pageUrl && (
                        <CardDescription className="truncate text-xs">
                          {session.pageUrl}
                        </CardDescription>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <Badge variant="success">{session.filledCount} filled</Badge>
                      {session.emptyCount > 0 && (
                        <Badge variant="secondary">{session.emptyCount} empty</Badge>
                      )}
                      <Badge variant={session.confirmed ? 'default' : 'outline'}>
                        {session.confirmed ? 'Confirmed' : 'Pending'}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                {expandedSession === session.id && (
                  <CardContent className="pt-0">
                    <div className="rounded-lg border border-border divide-y divide-border">
                      {session.entries.map((entry) => (
                        <div key={entry.id} className="flex items-start justify-between p-3 text-sm">
                          <div className="min-w-0">
                            <p className="font-medium">{entry.fieldLabel}</p>
                            {entry.fieldType && (
                              <span className="text-xs text-muted-foreground">{entry.fieldType}</span>
                            )}
                          </div>
                          <div className="text-right shrink-0 ml-4 max-w-[55%]">
                            {entry.wasEmpty ? (
                              <span className="text-xs text-muted-foreground">{entry.emptyReason || 'No value'}</span>
                            ) : (
                              <span className="text-xs text-success truncate block">{entry.filledValue}</span>
                            )}
                          </div>
                        </div>
                      ))}
                      {session.entries.length === 0 && (
                        <p className="p-3 text-sm text-muted-foreground">No field details recorded</p>
                      )}
                    </div>
                  </CardContent>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* Screenshots Tab */}
      {activeTab === 'screenshots' && (
        <Card>
          <CardHeader>
            <CardTitle>Screenshots</CardTitle>
            <CardDescription>
              Screenshots captured during the application process
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ScreenshotGallery screenshots={screenshots} onScreenshotsChange={fetchScreenshots} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
