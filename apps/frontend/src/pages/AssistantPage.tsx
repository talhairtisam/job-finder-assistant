import { useState, useEffect, useRef } from 'react';
import api, { API_URL } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { User, FileUp, Globe, Save, Upload, Check, ChevronDown, ChevronRight, CheckCircle2, XCircle } from 'lucide-react';
import { toast } from 'sonner';

interface ExperienceEntry {
  title: string;
  company: string;
  duration: string;
  description: string;
}

interface ProjectEntry {
  name: string;
  description: string;
  technologies: string;
  url?: string;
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
  education: string;
  projects: string;
  workAuthorization: string;
  salaryExpectations: string;
  previousRate: string;
  askingRate: string;
  availability: string;
  interviewAvailability: string;
}

interface CvVersion {
  id: number;
  filename: string;
  originalName: string;
  version: number;
  isActive: boolean;
  extractedText: string;
  createdAt: string;
  cvType: string;
  jobId: number | null;
  job?: { company: string; role: string } | null;
}

interface AutofillEntry {
  id: number;
  fieldLabel: string;
  fieldType: string;
  profileField: string;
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

export function AssistantPage() {
  const [tab, setTab] = useState<'profile' | 'cv' | 'portfolio' | 'autofill'>('profile');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cvs, setCvs] = useState<CvVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Autofill history
  const [sessions, setSessions] = useState<AutofillSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [expandedSession, setExpandedSession] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([
      api.get('/profile').then((r) => setProfile(r.data.data)),
      api.get('/cv').then((r) => setCvs(r.data.data || [])),
    ])
      .catch(() => toast.error('Failed to load data'))
      .finally(() => setLoading(false));
  }, []);

  const saveProfile = async () => {
    setSaving(true);
    try {
      const res = await api.put('/profile', profile);
      setProfile(res.data.data);
      toast.success('Profile saved');
    } catch {
      toast.error('Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  const setPrimary = async (cvId: number) => {
    try {
      await api.patch(`/cv/${cvId}/set-primary`);
      const res = await api.get('/cv');
      setCvs(res.data.data || []);
      toast.success('Primary CV updated');
    } catch {
      toast.error('Failed to set primary CV');
    }
  };

  const uploadCv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('cv', file);
      await api.post('/cv/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      const res = await api.get('/cv');
      setCvs(res.data.data || []);
      toast.success('CV uploaded successfully');
    } catch {
      toast.error('Failed to upload CV');
    } finally {
      setUploading(false);
    }
  };

  const fetchSessions = async () => {
    setSessionsLoading(true);
    try {
      const res = await api.get('/autofill/sessions');
      setSessions(res.data.data || []);
    } catch {
      toast.error('Failed to load autofill history');
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'autofill' && sessions.length === 0) {
      fetchSessions();
    }
  }, [tab]);

  if (loading) {
    return <div className="space-y-4"><Skeleton className="h-8 w-48" /><Skeleton className="h-96 w-full" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Assistant</h1>
        <p className="text-sm text-muted-foreground">Manage your profile, CV, and portfolio</p>
      </div>

      {profile && !profile.fullName?.trim() && !profile.email?.trim() && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          Complete your profile and upload a CV before generating cover letters or autofilling applications.
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-border">
        {(['profile', 'cv', 'portfolio', 'autofill'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors capitalize ${
              tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            {t === 'cv' ? 'CV Manager' : t === 'autofill' ? 'Autofill History' : t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* Profile Tab */}
      {tab === 'profile' && profile && (
        <div className="space-y-6">
          {/* Personal Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><User className="h-5 w-5" /> Personal Information</CardTitle>
              <CardDescription>Your identity and contact details for autofill</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs text-muted-foreground">Full Name</label><Input value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">Preferred Name</label><Input value={profile.preferredName} onChange={(e) => setProfile({ ...profile, preferredName: e.target.value })} placeholder="e.g. Alex" /></div>
                <div><label className="text-xs text-muted-foreground">Email</label><Input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">Phone</label><Input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">WhatsApp Number</label><Input value={profile.whatsappNumber} onChange={(e) => setProfile({ ...profile, whatsappNumber: e.target.value })} placeholder="+1..." /></div>
                <div><label className="text-xs text-muted-foreground">Address</label><Input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">City</label><Input value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">Country</label><Input value={profile.country} onChange={(e) => setProfile({ ...profile, country: e.target.value })} /></div>
              </div>
            </CardContent>
          </Card>

          {/* Online Profiles */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Online Profiles</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs text-muted-foreground">LinkedIn URL</label><Input value={profile.linkedinUrl} onChange={(e) => setProfile({ ...profile, linkedinUrl: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">GitHub URL</label><Input value={profile.githubUrl} onChange={(e) => setProfile({ ...profile, githubUrl: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">Portfolio URL</label><Input value={profile.portfolioUrl} onChange={(e) => setProfile({ ...profile, portfolioUrl: e.target.value })} /></div>
                <div><label className="text-xs text-muted-foreground">Website</label><Input value={profile.website} onChange={(e) => setProfile({ ...profile, website: e.target.value })} /></div>
              </div>
            </CardContent>
          </Card>

          {/* Professional Details */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Professional Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div><label className="text-xs text-muted-foreground">Professional Summary</label><Textarea value={profile.summary} onChange={(e) => setProfile({ ...profile, summary: e.target.value })} rows={3} /></div>
              <div><label className="text-xs text-muted-foreground">Skills (comma-separated)</label><Textarea value={profile.skills} onChange={(e) => setProfile({ ...profile, skills: e.target.value })} rows={2} /></div>
              <div><label className="text-xs text-muted-foreground">Tools & Technologies (comma-separated)</label><Textarea value={profile.tools} onChange={(e) => setProfile({ ...profile, tools: e.target.value })} rows={2} placeholder="e.g. Cypress, Selenium, Jira, Postman, VS Code..." /></div>
              <div><label className="text-xs text-muted-foreground">Work Authorization</label><Input value={profile.workAuthorization} onChange={(e) => setProfile({ ...profile, workAuthorization: e.target.value })} /></div>
            </CardContent>
          </Card>

          {/* Rates & Availability */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Rates & Availability</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs text-muted-foreground">Salary Expectations</label><Input value={profile.salaryExpectations} onChange={(e) => setProfile({ ...profile, salaryExpectations: e.target.value })} placeholder="e.g. $80,000 - $100,000" /></div>
                <div><label className="text-xs text-muted-foreground">Previous Rate ($/hr)</label><Input value={profile.previousRate} onChange={(e) => setProfile({ ...profile, previousRate: e.target.value })} placeholder="e.g. $25/hr" /></div>
                <div><label className="text-xs text-muted-foreground">Asking Rate ($/hr)</label><Input value={profile.askingRate} onChange={(e) => setProfile({ ...profile, askingRate: e.target.value })} placeholder="e.g. $30/hr" /></div>
                <div><label className="text-xs text-muted-foreground">Availability</label><Input value={profile.availability} onChange={(e) => setProfile({ ...profile, availability: e.target.value })} placeholder="e.g. Immediately, 2 weeks notice" /></div>
              </div>
              <div><label className="text-xs text-muted-foreground">Interview Availability</label><Input value={profile.interviewAvailability} onChange={(e) => setProfile({ ...profile, interviewAvailability: e.target.value })} placeholder="e.g. Mon-Fri, 9am-5pm PST" /></div>
            </CardContent>
          </Card>

          {/* Experience */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Experience</CardTitle>
              <CardDescription>Your work experience (used for autofill and cover letters)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(() => {
                let entries: ExperienceEntry[] = [];
                try { entries = JSON.parse(profile.experience || '[]'); } catch { entries = []; }
                return entries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No experience entries. Add from your CV or manually.</p>
                ) : (
                  entries.map((exp, i) => (
                    <div key={i} className="rounded-lg border border-border p-3 space-y-2">
                      <div className="grid grid-cols-2 gap-3">
                        <div><label className="text-xs text-muted-foreground">Title</label><Input value={exp.title} onChange={(e) => {
                          const updated = [...entries]; updated[i] = { ...exp, title: e.target.value };
                          setProfile({ ...profile, experience: JSON.stringify(updated) });
                        }} /></div>
                        <div><label className="text-xs text-muted-foreground">Company</label><Input value={exp.company} onChange={(e) => {
                          const updated = [...entries]; updated[i] = { ...exp, company: e.target.value };
                          setProfile({ ...profile, experience: JSON.stringify(updated) });
                        }} /></div>
                      </div>
                      <div><label className="text-xs text-muted-foreground">Duration</label><Input value={exp.duration} onChange={(e) => {
                        const updated = [...entries]; updated[i] = { ...exp, duration: e.target.value };
                        setProfile({ ...profile, experience: JSON.stringify(updated) });
                      }} /></div>
                      <div><label className="text-xs text-muted-foreground">Description</label><Textarea value={exp.description} rows={2} onChange={(e) => {
                        const updated = [...entries]; updated[i] = { ...exp, description: e.target.value };
                        setProfile({ ...profile, experience: JSON.stringify(updated) });
                      }} /></div>
                      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => {
                        const updated = entries.filter((_, idx) => idx !== i);
                        setProfile({ ...profile, experience: JSON.stringify(updated) });
                      }}>Remove</Button>
                    </div>
                  ))
                );
              })()}
              <Button variant="outline" size="sm" onClick={() => {
                let entries: ExperienceEntry[] = [];
                try { entries = JSON.parse(profile.experience || '[]'); } catch { entries = []; }
                entries.push({ title: '', company: '', duration: '', description: '' });
                setProfile({ ...profile, experience: JSON.stringify(entries) });
              }}>+ Add Experience</Button>
            </CardContent>
          </Card>

          {/* Projects */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Projects</CardTitle>
              <CardDescription>Key projects for autofill and cover letters</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(() => {
                let entries: ProjectEntry[] = [];
                try { entries = JSON.parse(profile.projects || '[]'); } catch { entries = []; }
                return entries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No projects. Add from your CV or manually.</p>
                ) : (
                  entries.map((proj, i) => (
                    <div key={i} className="rounded-lg border border-border p-3 space-y-2">
                      <div className="grid grid-cols-2 gap-3">
                        <div><label className="text-xs text-muted-foreground">Project Name</label><Input value={proj.name} onChange={(e) => {
                          const updated = [...entries]; updated[i] = { ...proj, name: e.target.value };
                          setProfile({ ...profile, projects: JSON.stringify(updated) });
                        }} /></div>
                        <div><label className="text-xs text-muted-foreground">Technologies</label><Input value={proj.technologies} onChange={(e) => {
                          const updated = [...entries]; updated[i] = { ...proj, technologies: e.target.value };
                          setProfile({ ...profile, projects: JSON.stringify(updated) });
                        }} /></div>
                      </div>
                      <div><label className="text-xs text-muted-foreground">Description</label><Textarea value={proj.description} rows={2} onChange={(e) => {
                        const updated = [...entries]; updated[i] = { ...proj, description: e.target.value };
                        setProfile({ ...profile, projects: JSON.stringify(updated) });
                      }} /></div>
                      <div><label className="text-xs text-muted-foreground">URL (optional)</label><Input value={proj.url || ''} onChange={(e) => {
                        const updated = [...entries]; updated[i] = { ...proj, url: e.target.value };
                        setProfile({ ...profile, projects: JSON.stringify(updated) });
                      }} /></div>
                      <Button variant="ghost" size="sm" className="text-destructive" onClick={() => {
                        const updated = entries.filter((_, idx) => idx !== i);
                        setProfile({ ...profile, projects: JSON.stringify(updated) });
                      }}>Remove</Button>
                    </div>
                  ))
                );
              })()}
              <Button variant="outline" size="sm" onClick={() => {
                let entries: ProjectEntry[] = [];
                try { entries = JSON.parse(profile.projects || '[]'); } catch { entries = []; }
                entries.push({ name: '', description: '', technologies: '', url: '' });
                setProfile({ ...profile, projects: JSON.stringify(entries) });
              }}>+ Add Project</Button>
            </CardContent>
          </Card>

          <Button onClick={saveProfile} disabled={saving} size="lg" className="w-full">
            {saving ? 'Saving...' : <><Save className="mr-2 h-4 w-4" /> Save Profile</>}
          </Button>
        </div>
      )}

      {/* CV Tab */}
      {tab === 'cv' && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileUp className="h-5 w-5" /> Upload CV</CardTitle>
              <CardDescription>Upload a PDF version of your CV. Text will be extracted automatically.</CardDescription>
            </CardHeader>
            <CardContent>
              <input ref={fileRef} type="file" accept=".pdf" className="hidden" onChange={uploadCv} />
              <Button onClick={() => fileRef.current?.click()} disabled={uploading}>
                {uploading ? 'Uploading...' : <><Upload className="mr-2 h-4 w-4" /> Upload PDF</>}
              </Button>
            </CardContent>
          </Card>

          {/* Primary CVs */}
          <Card>
            <CardHeader>
              <CardTitle>Primary CVs</CardTitle>
              <CardDescription>Your uploaded CVs. The active one is used for ATS scoring.</CardDescription>
            </CardHeader>
            <CardContent>
              {cvs.filter((cv) => cv.cvType !== 'secondary').length === 0 ? (
                <p className="text-sm text-muted-foreground">No CVs uploaded yet</p>
              ) : (
                <div className="space-y-2">
                  {cvs.filter((cv) => cv.cvType !== 'secondary').map((cv) => (
                    <div key={cv.id} className="flex items-center justify-between rounded-lg border border-border p-3">
                      <div className="flex items-center gap-3">
                        <FileUp className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">{cv.originalName}</p>
                          <p className="text-xs text-muted-foreground">Version {cv.version} · {new Date(cv.createdAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {cv.isActive ? (
                          <Badge variant="success"><Check className="mr-1 h-3 w-3" /> Active</Badge>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => setPrimary(cv.id)}>Set as Primary</Button>
                        )}
                        <a href={`${API_URL}/downloads/${cv.filename}`} target="_blank" rel="noopener noreferrer">
                          <Button variant="ghost" size="sm">Download</Button>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Optimized CVs (secondary) */}
          {cvs.filter((cv) => cv.cvType === 'secondary').length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Optimized CVs</CardTitle>
                <CardDescription>Job-specific CVs generated by ATS optimization.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {cvs.filter((cv) => cv.cvType === 'secondary').map((cv) => (
                    <div key={cv.id} className="flex items-center justify-between rounded-lg border border-border p-3">
                      <div className="flex items-center gap-3">
                        <FileUp className="h-4 w-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm font-medium">{cv.originalName}</p>
                          <p className="text-xs text-muted-foreground">
                            {cv.job ? `${cv.job.company} — ${cv.job.role}` : `Version ${cv.version}`} · {new Date(cv.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">Optimized</Badge>
                        <a href={`${API_URL}/downloads/${cv.filename}`} target="_blank" rel="noopener noreferrer">
                          <Button variant="ghost" size="sm">Download</Button>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Portfolio Tab */}
      {tab === 'portfolio' && profile && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Globe className="h-5 w-5" /> Portfolio</CardTitle>
            <CardDescription>
              Set your portfolio URL under Profile → Online Profiles. It is used in cover letters, autofill, and here.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {profile.portfolioUrl ? (
              <>
                <a
                  href={profile.portfolioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-primary hover:underline text-lg font-medium"
                >
                  <Globe className="h-5 w-5" />
                  {profile.portfolioUrl}
                </a>
                <div className="rounded-lg border border-border overflow-hidden">
                  <iframe
                    src={profile.portfolioUrl}
                    title="Portfolio"
                    className="w-full h-[600px]"
                    sandbox="allow-scripts allow-same-origin"
                  />
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                No portfolio URL set yet. Add one on the Profile tab to preview it here.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Autofill History Tab */}
      {tab === 'autofill' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">Autofill Sessions</h2>
              <p className="text-sm text-muted-foreground">Every form the extension has filled — confirmed or not</p>
            </div>
            <Button variant="outline" size="sm" onClick={fetchSessions} disabled={sessionsLoading}>
              {sessionsLoading ? 'Loading...' : 'Refresh'}
            </Button>
          </div>

          {sessionsLoading && sessions.length === 0 ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
            </div>
          ) : sessions.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <CheckCircle2 className="mb-4 h-12 w-12 text-muted-foreground" />
                <p className="text-lg font-medium">No autofill sessions yet</p>
                <p className="text-sm text-muted-foreground">
                  Sessions appear here after you use the browser extension to autofill job application forms
                </p>
              </CardContent>
            </Card>
          ) : (
            sessions.map((session) => (
              <Card key={session.id}>
                <CardHeader
                  className="cursor-pointer py-3"
                  onClick={() => setExpandedSession(expandedSession === session.id ? null : session.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      {expandedSession === session.id
                        ? <ChevronDown className="h-4 w-4 shrink-0" />
                        : <ChevronRight className="h-4 w-4 shrink-0" />}
                      <div className="min-w-0">
                        <CardTitle className="text-sm font-medium truncate">
                          {session.pageTitle || session.pageUrl || 'Unknown Page'}
                        </CardTitle>
                        {session.pageUrl && (
                          <a
                            href={session.pageUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-xs text-muted-foreground hover:text-primary truncate block"
                          >
                            {session.pageUrl}
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <Badge variant="success">{session.filledCount} filled</Badge>
                      {session.emptyCount > 0 && (
                        <Badge variant="warning">{session.emptyCount} empty</Badge>
                      )}
                      <Badge variant={session.confirmed ? 'default' : 'outline'}>
                        {session.confirmed ? 'Confirmed' : 'Pending'}
                      </Badge>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(session.createdAt).toLocaleDateString()}
                      </span>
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
                              <div className="flex items-center gap-1.5 text-warning justify-end">
                                <XCircle className="h-3.5 w-3.5 shrink-0" />
                                <span className="text-xs">{entry.emptyReason || 'No value available'}</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-success justify-end">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="text-xs truncate">{entry.filledValue}</span>
                              </div>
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
    </div>
  );
}
