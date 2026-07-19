import { useState } from 'react';
import { Screenshot } from '@job-finder-assistant/shared';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, ExternalLink, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import api, { API_URL } from '@/lib/api';

interface ScreenshotGalleryProps {
  screenshots: Screenshot[];
  onScreenshotsChange: () => void;
}

export function ScreenshotGallery({ screenshots, onScreenshotsChange }: ScreenshotGalleryProps) {
  const [lightboxImage, setLightboxImage] = useState<Screenshot | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);

  const deleteScreenshot = async (id: number) => {
    if (!confirm('Are you sure you want to delete this screenshot?')) return;

    setDeleting(id);
    try {
      await api.delete(`/screenshots/${id}`);
      toast.success('Screenshot deleted');
      onScreenshotsChange();
    } catch {
      toast.error('Failed to delete screenshot');
    } finally {
      setDeleting(null);
    }
  };

  if (screenshots.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>No screenshots captured yet</p>
        <p className="text-sm mt-1">Use the Chrome extension to capture screenshots during autofill</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {screenshots.map((screenshot) => (
          <Card key={screenshot.id} className="overflow-hidden">
            <CardContent className="p-0">
              <div
                className="relative aspect-video bg-muted cursor-pointer hover:opacity-90 transition-opacity"
                onClick={() => setLightboxImage(screenshot)}
              >
                <img
                  src={`${API_URL}${screenshot.filePath}`}
                  alt={screenshot.pageTitle || 'Screenshot'}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3 space-y-2">
                <div>
                  <p className="text-sm font-medium truncate">{screenshot.pageTitle || 'Untitled'}</p>
                  {screenshot.pageUrl && (
                    <a
                      href={screenshot.pageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-primary hover:underline flex items-center gap-1 mt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      View page
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">
                    {new Date(screenshot.createdAt).toLocaleDateString()}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                    onClick={() => deleteScreenshot(screenshot.id)}
                    disabled={deleting === screenshot.id}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <Button
            variant="ghost"
            size="sm"
            className="absolute top-4 right-4 text-white hover:bg-white/20"
            onClick={() => setLightboxImage(null)}
          >
            <X className="h-5 w-5" />
          </Button>
          <div className="max-w-5xl w-full" onClick={(e) => e.stopPropagation()}>
            <img
              src={`${API_URL}${lightboxImage.filePath}`}
              alt={lightboxImage.pageTitle || 'Screenshot'}
              className="w-full h-auto rounded-lg"
            />
            <div className="mt-4 text-white">
              <p className="font-medium">{lightboxImage.pageTitle}</p>
              {lightboxImage.pageUrl && (
                <a
                  href={lightboxImage.pageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-400 hover:underline flex items-center gap-1 mt-1"
                >
                  {lightboxImage.pageUrl}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              <p className="text-sm text-gray-400 mt-2">
                {new Date(lightboxImage.createdAt).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
