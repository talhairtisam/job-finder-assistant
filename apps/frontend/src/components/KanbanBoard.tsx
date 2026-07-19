import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import api from '@/lib/api';
import { ALL_JOB_STATUSES } from '@job-finder-assistant/shared';
import { JobModal } from './JobModal';

interface Job {
  id: number;
  company: string;
  role: string;
  location: string;
  jobUrl: string;
  jobDescription: string;
  platform: string;
  status: string;
  createdAt: string;
  submittedAt: string | null;
  atsAnalyses?: { score: number }[];
}

interface KanbanBoardProps {
  jobs: Job[];
  onJobsChange: () => void;
  statusFilter?: string;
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

export function KanbanBoard({ jobs, onJobsChange, statusFilter = 'All' }: KanbanBoardProps) {
  const [draggedJob, setDraggedJob] = useState<Job | null>(null);
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);

  // Determine which statuses to show based on filter
  const statusesToShow = statusFilter === 'All'
    ? ALL_JOB_STATUSES
    : ALL_JOB_STATUSES.filter(s => s === statusFilter);

  const jobsByStatus = ALL_JOB_STATUSES.reduce((acc, status) => {
    acc[status] = jobs.filter(j => j.status === status);
    return acc;
  }, {} as Record<string, Job[]>);

  const handleDragStart = (e: React.DragEvent, job: Job) => {
    setDraggedJob(job);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e: React.DragEvent, newStatus: string) => {
    e.preventDefault();
    if (!draggedJob || draggedJob.status === newStatus) {
      setDraggedJob(null);
      return;
    }

    try {
      await api.put(`/jobs/${draggedJob.id}/status`, { status: newStatus });
      toast.success(`Moved to ${newStatus}`);
      onJobsChange();
    } catch {
      toast.error('Failed to update status');
    } finally {
      setDraggedJob(null);
    }
  };

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {statusesToShow.map((status) => (
        <div
          key={status}
          className="flex-shrink-0 w-80"
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(e, status)}
        >
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-sm">{status}</h3>
              <Badge variant={statusVariant(status)} className="h-5 px-1.5 text-xs">
                {jobsByStatus[status]?.length || 0}
              </Badge>
            </div>
          </div>

          <div className="space-y-2 min-h-[200px] rounded-lg border-2 border-dashed border-border p-2">
            {jobsByStatus[status]?.map((job) => (
              <Card
                key={job.id}
                draggable
                onDragStart={(e) => handleDragStart(e, job)}
                onClick={() => setSelectedJob(job)}
                className={`cursor-pointer hover:shadow-md transition-all ${
                  draggedJob?.id === job.id ? 'opacity-50' : ''
                }`}
              >
                <CardContent className="p-4">
                  <div className="space-y-2">
                    <div>
                      <h4 className="font-semibold text-sm">{job.company}</h4>
                      <p className="text-xs text-muted-foreground">{job.role}</p>
                    </div>
                    {job.location && (
                      <p className="text-xs text-muted-foreground truncate">{job.location}</p>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t">
                      <span className="text-xs text-muted-foreground">
                        {new Date(job.createdAt).toLocaleDateString()}
                      </span>
                      {job.atsAnalyses?.[0] && (
                        <span className={`text-xs font-medium ${
                          job.atsAnalyses[0].score >= 70
                            ? 'text-success'
                            : job.atsAnalyses[0].score >= 50
                            ? 'text-warning'
                            : 'text-destructive'
                        }`}>
                          {job.atsAnalyses[0].score}%
                        </span>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ))}

      {/* Job Detail Modal */}
      {selectedJob && (
        <JobModal
          job={selectedJob}
          onClose={() => setSelectedJob(null)}
          onUpdate={() => {
            setSelectedJob(null);
            onJobsChange();
          }}
        />
      )}
    </div>
  );
}
