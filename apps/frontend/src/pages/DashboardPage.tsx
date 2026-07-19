import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Briefcase, Plus, ExternalLink, Search, FileText, MapPin, LayoutGrid, Table as TableIcon, ChevronLeft, ChevronRight, Trash2, Pencil, Calendar } from 'lucide-react';
import { toast } from 'sonner';
import { ALL_JOB_STATUSES } from '@job-finder-assistant/shared';
import { KanbanBoard } from '@/components/KanbanBoard';

interface Job {
  id: number;
  company: string;
  role: string;
  location: string;
  jobUrl: string;
  jobDescription: string;
  platform: string;
  status: string;
  submittedAt: string | null;
  createdAt: string;
  coverLetters?: { id: number }[];
  atsAnalyses?: { score: number }[];
}

const statusVariant = (status: string) => {
  switch (status) {
    case 'Saved': return 'secondary' as const;
    case 'In Progress': return 'warning' as const;
    case 'Submitted': return 'success' as const;
    case 'Applied': return 'default' as const;
    case 'Screening':
    case 'Assessment':
    case 'Interview':
    case 'Final Round': return 'warning' as const;
    case 'Offer':
    case 'Hired': return 'success' as const;
    case 'Rejected': return 'destructive' as const;
    default: return 'secondary' as const;
  }
};

const STATUS_TABS = ['All', ...ALL_JOB_STATUSES] as const;

export function DashboardPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [showAdd, setShowAdd] = useState(false);
  const [view, setView] = useState<'table' | 'kanban'>('table');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [customDateFrom, setCustomDateFrom] = useState('');
  const [customDateTo, setCustomDateTo] = useState('');
  const [newJob, setNewJob] = useState({ company: '', role: '', jobUrl: '', location: '', jobDescription: '' });
  const [editJob, setEditJob] = useState<Job | null>(null);
  const [deleteJobId, setDeleteJobId] = useState<number | null>(null);
  const navigate = useNavigate();

  const fetchJobs = async () => {
    setLoading(true);
    try {
      // In Kanban view, fetch all jobs (no pagination, high limit)
      // In Table view, use pagination (20 per page)
      const params = new URLSearchParams({
        page: view === 'kanban' ? '1' : page.toString(),
        limit: view === 'kanban' ? '1000' : '20', // High limit for Kanban to get all jobs
        ...(statusFilter !== 'All' && { status: statusFilter }),
        ...(search && { search }),
        ...(dateFilter !== 'all' && { dateFilter }),
        ...(dateFilter === 'custom' && customDateFrom && { dateFrom: customDateFrom }),
        ...(dateFilter === 'custom' && customDateTo && { dateTo: customDateTo }),
      });

      const res = await api.get(`/jobs?${params}`);
      const data = res.data.data;
      setJobs(data.jobs || []);
      setTotal(data.pagination?.total || 0);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch {
      toast.error('Failed to load jobs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [page, statusFilter, search, dateFilter, customDateFrom, customDateTo, view]);

  // Reset to page 1 when filters change
  useEffect(() => {
    if (page !== 1) setPage(1);
  }, [statusFilter, search, dateFilter, customDateFrom, customDateTo]);

  const addJob = async () => {
    if (!newJob.company || !newJob.role) {
      toast.error('Company and role are required');
      return;
    }
    try {
      await api.post('/jobs', newJob);
      setNewJob({ company: '', role: '', jobUrl: '', location: '', jobDescription: '' });
      setShowAdd(false);
      fetchJobs();
      toast.success('Job added');
    } catch {
      toast.error('Failed to add job');
    }
  };

  const updateJob = async () => {
    if (!editJob || !editJob.company || !editJob.role) {
      toast.error('Company and role are required');
      return;
    }
    try {
      await api.put(`/jobs/${editJob.id}`, editJob);
      setEditJob(null);
      fetchJobs();
      toast.success('Job updated');
    } catch {
      toast.error('Failed to update job');
    }
  };

  const deleteJob = async () => {
    if (!deleteJobId) return;
    try {
      await api.delete(`/jobs/${deleteJobId}`);
      setDeleteJobId(null);
      fetchJobs();
      toast.success('Job deleted');
    } catch {
      toast.error('Failed to delete job');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Job Applications</h1>
          <p className="text-sm text-muted-foreground">{total} jobs tracked</p>
        </div>
        <div className="flex items-center gap-2">
          {/* View Toggle */}
          <div className="flex rounded-lg border border-border p-1">
            <button
              onClick={() => setView('table')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                view === 'table'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              <TableIcon className="h-3 w-3" />
              Table
            </button>
            <button
              onClick={() => setView('kanban')}
              className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                view === 'kanban'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              <LayoutGrid className="h-3 w-3" />
              Kanban
            </button>
          </div>
          <Button onClick={() => setShowAdd(!showAdd)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Job
          </Button>
        </div>
      </div>

      {showAdd && (
        <Card>
          <CardContent className="pt-6">
            <div className="grid grid-cols-2 gap-4">
              <Input placeholder="Company *" value={newJob.company} onChange={(e) => setNewJob({ ...newJob, company: e.target.value })} />
              <Input placeholder="Role *" value={newJob.role} onChange={(e) => setNewJob({ ...newJob, role: e.target.value })} />
              <Input placeholder="Job URL" value={newJob.jobUrl} onChange={(e) => setNewJob({ ...newJob, jobUrl: e.target.value })} />
              <Input placeholder="Location" value={newJob.location} onChange={(e) => setNewJob({ ...newJob, location: e.target.value })} />
            </div>
            <Textarea
              className="mt-4"
              placeholder="Job Description (paste the full job posting here)..."
              value={newJob.jobDescription}
              onChange={(e) => setNewJob({ ...newJob, jobDescription: e.target.value })}
              rows={6}
            />
            <div className="mt-4 flex gap-2">
              <Button onClick={addJob}>Save Job</Button>
              <Button variant="ghost" onClick={() => setShowAdd(false)}>Cancel</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          {/* Status Filter Dropdown */}
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium whitespace-nowrap">Status:</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-border bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary min-w-[150px]"
            >
              {STATUS_TABS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          {/* Date Filter Dropdown */}
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium whitespace-nowrap">
              <Calendar className="h-4 w-4 inline-block mr-1" />
              Date:
            </label>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 rounded-md border border-border bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary min-w-[150px]"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="weekly">Last 7 Days</option>
              <option value="monthly">Last 30 Days</option>
              <option value="yearly">Last Year</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-10"
              placeholder="Search jobs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Custom Date Range Inputs */}
        {dateFilter === 'custom' && (
          <div className="flex items-center gap-3 pl-2">
            <label className="text-sm font-medium whitespace-nowrap">From:</label>
            <Input
              type="date"
              value={customDateFrom}
              onChange={(e) => setCustomDateFrom(e.target.value)}
              className="max-w-[180px]"
            />
            <label className="text-sm font-medium whitespace-nowrap">To:</label>
            <Input
              type="date"
              value={customDateTo}
              onChange={(e) => setCustomDateTo(e.target.value)}
              className="max-w-[180px]"
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full" />)}
        </div>
      ) : jobs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Briefcase className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-lg font-medium">{total === 0 ? 'No jobs yet' : 'No matching jobs'}</p>
            <p className="text-sm text-muted-foreground">
              {total === 0
                ? 'Add a job manually or use the Chrome extension to scrape job listings'
                : 'Try changing filters or search terms'}
            </p>
          </CardContent>
        </Card>
      ) : view === 'kanban' ? (
        <KanbanBoard jobs={jobs} onJobsChange={fetchJobs} statusFilter={statusFilter} />
      ) : (
        <>
          <div className="rounded-xl border border-border">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border text-left text-sm text-muted-foreground">
                  <th className="p-4 font-medium">Company</th>
                  <th className="p-4 font-medium">Role</th>
                  <th className="p-4 font-medium">Location</th>
                  <th className="p-4 font-medium">Status</th>
                  <th className="p-4 font-medium">ATS</th>
                  <th className="p-4 font-medium">Date</th>
                  <th className="p-4 font-medium w-10">JD</th>
                  <th className="p-4 font-medium w-10">Link</th>
                  <th className="p-4 font-medium w-20">Actions</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr
                    key={job.id}
                    className="border-b border-border transition-colors hover:bg-muted/50 cursor-pointer"
                    onClick={() => navigate(`/jobs/${job.id}`)}
                  >
                    <td className="p-4 font-medium">{job.company}</td>
                    <td className="p-4 text-sm">{job.role}</td>
                    <td className="p-4 text-sm text-muted-foreground">
                      {job.location ? (
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[120px]">{job.location}</span>
                        </span>
                      ) : '—'}
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col gap-1">
                        <Badge variant={statusVariant(job.status)}>{job.status}</Badge>
                        {job.submittedAt && (
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(job.submittedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-4 text-sm">
                      {job.atsAnalyses?.[0] ? (
                        <span className={job.atsAnalyses[0].score >= 70 ? 'text-success' : job.atsAnalyses[0].score >= 50 ? 'text-warning' : 'text-destructive'}>
                          {job.atsAnalyses[0].score}%
                        </span>
                      ) : '—'}
                    </td>
                    <td className="p-4 text-sm text-muted-foreground">
                      {new Date(job.createdAt).toLocaleDateString()}
                    </td>
                    <td className="p-4 text-center">
                      {job.jobDescription ? (
                        <span title="Has job description">
                          <FileText className="h-4 w-4 text-success inline-block" />
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="p-4">
                      {job.jobUrl && (
                        <a
                          href={job.jobUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-primary hover:text-primary/80"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditJob(job);
                          }}
                          className="text-primary hover:text-primary/80 transition-colors"
                          title="Edit job"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteJobId(job.id);
                          }}
                          className="text-destructive hover:text-destructive/80 transition-colors"
                          title="Delete job"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination - only show in table view */}
          {view === 'table' && totalPages > 1 && (
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">
                Showing {(page - 1) * 20 + 1} to {Math.min(page * 20, total)} of {total} jobs
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Button>
                <div className="text-sm">
                  Page {page} of {totalPages}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Edit Job Modal */}
      {editJob && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50">
          <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <CardContent className="pt-6">
              <h2 className="text-xl font-bold mb-4">Edit Job</h2>
              <div className="grid grid-cols-2 gap-4">
                <Input
                  placeholder="Company *"
                  value={editJob.company}
                  onChange={(e) => setEditJob({ ...editJob, company: e.target.value })}
                />
                <Input
                  placeholder="Role *"
                  value={editJob.role}
                  onChange={(e) => setEditJob({ ...editJob, role: e.target.value })}
                />
                <Input
                  placeholder="Job URL"
                  value={editJob.jobUrl}
                  onChange={(e) => setEditJob({ ...editJob, jobUrl: e.target.value })}
                />
                <Input
                  placeholder="Location"
                  value={editJob.location}
                  onChange={(e) => setEditJob({ ...editJob, location: e.target.value })}
                />
              </div>
              <Textarea
                className="mt-4"
                placeholder="Job Description..."
                value={editJob.jobDescription}
                onChange={(e) => setEditJob({ ...editJob, jobDescription: e.target.value })}
                rows={6}
              />
              <div className="mt-4 flex gap-2">
                <Button onClick={updateJob}>Save Changes</Button>
                <Button variant="ghost" onClick={() => setEditJob(null)}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteJobId && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50">
          <Card className="w-full max-w-md">
            <CardContent className="pt-6">
              <h2 className="text-xl font-bold mb-2">Delete Job?</h2>
              <p className="text-sm text-muted-foreground mb-4">
                This will permanently delete this job and all related data (cover letters, ATS analyses, autofill sessions, activity logs).
                This action cannot be undone.
              </p>
              <div className="flex gap-2">
                <Button variant="destructive" onClick={deleteJob}>Delete</Button>
                <Button variant="ghost" onClick={() => setDeleteJobId(null)}>Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
