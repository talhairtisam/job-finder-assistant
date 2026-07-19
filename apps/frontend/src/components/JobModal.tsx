import { useState, useEffect } from 'react';
import { X, Send, ExternalLink, Calendar, MapPin, Building2, Briefcase } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import api from '@/lib/api';
import { ALL_JOB_STATUSES, Comment } from '@job-finder-assistant/shared';
import { formatDistanceToNow } from '@/lib/timeUtils';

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

interface JobModalProps {
  job: Job;
  onClose: () => void;
  onUpdate: () => void;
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

export function JobModal({ job, onClose, onUpdate }: JobModalProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);

  useEffect(() => {
    fetchComments();
  }, [job.id]);

  const fetchComments = async () => {
    setLoadingComments(true);
    try {
      const res = await api.get(`/comments/job/${job.id}`);
      setComments(res.data.data);
    } catch {
      toast.error('Failed to load comments');
    } finally {
      setLoadingComments(false);
    }
  };

  const addComment = async () => {
    if (!newComment.trim()) return;

    setSubmittingComment(true);
    try {
      await api.post('/comments', {
        jobId: job.id,
        content: newComment,
      });
      setNewComment('');
      fetchComments();
      toast.success('Comment added');
    } catch {
      toast.error('Failed to add comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const changeStatus = async (newStatus: string) => {
    if (newStatus === job.status) return;

    setChangingStatus(true);
    try {
      await api.put(`/jobs/${job.id}/status`, { status: newStatus });
      toast.success(`Status updated to ${newStatus}`);
      onUpdate();
    } catch {
      toast.error('Failed to update status');
    } finally {
      setChangingStatus(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="bg-background border border-border rounded-lg shadow-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex items-center gap-3 flex-1">
            <Building2 className="h-6 w-6 text-muted-foreground" />
            <div className="flex-1">
              <h2 className="text-xl font-bold">{job.company}</h2>
              <p className="text-sm text-muted-foreground">{job.role}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-muted rounded-md transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Status & Quick Info */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                Status
              </label>
              <select
                value={job.status}
                onChange={(e) => changeStatus(e.target.value)}
                disabled={changingStatus}
                className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
              >
                {ALL_JOB_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">
                ATS Score
              </label>
              <div className="flex items-center h-10">
                {job.atsAnalyses?.[0] ? (
                  <Badge
                    variant={job.atsAnalyses[0].score >= 70 ? 'success' : job.atsAnalyses[0].score >= 50 ? 'warning' : 'destructive'}
                    className="text-sm"
                  >
                    {job.atsAnalyses[0].score}%
                  </Badge>
                ) : (
                  <span className="text-sm text-muted-foreground">No analysis yet</span>
                )}
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            {job.location && (
              <div className="flex items-center gap-2 text-sm">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                <span>{job.location}</span>
              </div>
            )}
            {job.platform && (
              <div className="flex items-center gap-2 text-sm">
                <Briefcase className="h-4 w-4 text-muted-foreground" />
                <span>{job.platform}</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-sm">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span>{new Date(job.createdAt).toLocaleDateString()}</span>
            </div>
            {job.jobUrl && (
              <a
                href={job.jobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-sm text-primary hover:underline"
              >
                <ExternalLink className="h-4 w-4" />
                <span>View Job Posting</span>
              </a>
            )}
          </div>

          {/* Description */}
          {job.jobDescription && (
            <div>
              <h3 className="text-sm font-semibold mb-2">Job Description</h3>
              <div className="max-h-48 overflow-y-auto whitespace-pre-wrap text-sm text-muted-foreground bg-muted/30 p-3 rounded-md">
                {job.jobDescription}
              </div>
            </div>
          )}

          {/* Comments Section */}
          <div>
            <h3 className="text-sm font-semibold mb-3">Comments</h3>

            {/* Add Comment */}
            <div className="mb-4">
              <Textarea
                placeholder="Add a comment..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                rows={3}
                className="mb-2"
              />
              <Button
                onClick={addComment}
                disabled={!newComment.trim() || submittingComment}
                size="sm"
              >
                <Send className="h-4 w-4 mr-2" />
                {submittingComment ? 'Posting...' : 'Post Comment'}
              </Button>
            </div>

            {/* Comments List */}
            {loadingComments ? (
              <p className="text-sm text-muted-foreground text-center py-4">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No comments yet. Be the first to comment!</p>
            ) : (
              <div className="space-y-3">
                {comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="bg-muted/30 p-3 rounded-md"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium">You</span>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                    <p className="text-sm whitespace-pre-wrap">{comment.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 p-4 border-t border-border">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button onClick={() => window.open(`/jobs/${job.id}`, '_blank')}>
            View Full Details
          </Button>
        </div>
      </div>
    </div>
  );
}
