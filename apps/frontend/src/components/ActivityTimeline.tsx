import { ActivityLog } from '@job-finder-assistant/shared';
import { Briefcase, FileText, BarChart, Upload, CheckCircle, Camera, Circle, RefreshCw } from 'lucide-react';
import { formatDistanceToNow } from '@/lib/timeUtils';

interface ActivityTimelineProps {
  logs: ActivityLog[];
}

const getActivityIcon = (action: string) => {
  switch (action) {
    case 'job_saved':
      return <Briefcase className="h-4 w-4" />;
    case 'status_changed':
      return <RefreshCw className="h-4 w-4" />;
    case 'cover_letter_generated':
      return <FileText className="h-4 w-4" />;
    case 'ats_analysis_run':
      return <BarChart className="h-4 w-4" />;
    case 'cv_uploaded':
      return <Upload className="h-4 w-4" />;
    case 'autofill_completed':
      return <CheckCircle className="h-4 w-4" />;
    case 'screenshot_captured':
      return <Camera className="h-4 w-4" />;
    default:
      return <Circle className="h-4 w-4" />;
  }
};

const getActivityLabel = (action: string) => {
  switch (action) {
    case 'job_saved':
      return 'Job saved';
    case 'status_changed':
      return 'Status changed';
    case 'cover_letter_generated':
      return 'Cover letter generated';
    case 'ats_analysis_run':
      return 'ATS analysis completed';
    case 'cv_uploaded':
      return 'CV uploaded';
    case 'autofill_completed':
      return 'Autofill completed';
    case 'screenshot_captured':
      return 'Screenshot captured';
    default:
      return action;
  }
};

const getActivityColor = (action: string) => {
  switch (action) {
    case 'job_saved':
      return 'text-primary bg-primary/10';
    case 'status_changed':
      return 'text-blue-500 bg-blue-500/10';
    case 'cover_letter_generated':
      return 'text-purple-500 bg-purple-500/10';
    case 'ats_analysis_run':
      return 'text-orange-500 bg-orange-500/10';
    case 'cv_uploaded':
      return 'text-green-500 bg-green-500/10';
    case 'autofill_completed':
      return 'text-success bg-success/10';
    case 'screenshot_captured':
      return 'text-pink-500 bg-pink-500/10';
    default:
      return 'text-muted-foreground bg-muted';
  }
};

export function ActivityTimeline({ logs }: ActivityTimelineProps) {
  if (logs.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Circle className="h-8 w-8 mx-auto mb-2" />
        <p className="text-sm">No activity yet</p>
      </div>
    );
  }

  return (
    <div className="relative space-y-4">
      {/* Timeline line */}
      <div className="absolute left-[13px] top-2 bottom-2 w-px bg-border" />

      {logs.map((log, index) => {
        let details = null;
        try {
          if (log.details) {
            details = JSON.parse(log.details);
          }
        } catch {
          details = log.details;
        }

        return (
          <div key={log.id} className="relative flex gap-3">
            {/* Icon */}
            <div className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full ${getActivityColor(log.action)}`}>
              {getActivityIcon(log.action)}
            </div>

            {/* Content */}
            <div className="flex-1 space-y-1 pb-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">{getActivityLabel(log.action)}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(log.createdAt), { addSuffix: true })}
                </p>
              </div>

              {/* Details */}
              {details && typeof details === 'object' && (
                <div className="text-xs text-muted-foreground">
                  {log.action === 'status_changed' && details.from && details.to && (
                    <span>
                      {details.from} → {details.to}
                    </span>
                  )}
                  {log.action === 'job_saved' && details.company && (
                    <span>
                      {details.company} - {details.role}
                    </span>
                  )}
                  {log.action === 'ats_analysis_run' && details.score !== undefined && (
                    <span>Score: {details.score}%</span>
                  )}
                  {log.action === 'autofill_completed' && details.filledCount && (
                    <span>
                      Filled {details.filledCount}/{details.totalFields} fields
                    </span>
                  )}
                  {log.action === 'screenshot_captured' && details.pageTitle && (
                    <span>{details.pageTitle}</span>
                  )}
                </div>
              )}
              {details && typeof details === 'string' && (
                <p className="text-xs text-muted-foreground">{details}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
