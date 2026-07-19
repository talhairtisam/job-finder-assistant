import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Settings, Shield, Key } from 'lucide-react';
import { toast } from 'sonner';

export function SettingsPage() {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-sm text-muted-foreground">Application configuration</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Key className="h-5 w-5" /> API Configuration</CardTitle>
          <CardDescription>Google Gemini API key is configured via the .env file on the server</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-xs text-muted-foreground">API Key Status</label>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-success" />
              <span className="text-sm">Configured on server (update in .env file)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Shield className="h-5 w-5" /> Security</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <ul className="space-y-2">
            <li>- API keys are stored server-side only, never exposed to browser</li>
            <li>- JWT tokens expire after 7 days</li>
            <li>- All AI requests are proxied through the backend</li>
            <li>- Form autofill requires explicit confirmation</li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Settings className="h-5 w-5" /> Chrome Extension</CardTitle>
          <CardDescription>Extension connection information</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Backend URL</span>
            <code className="rounded bg-muted px-2 py-0.5 text-xs">http://localhost:8008</code>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Frontend URL</span>
            <code className="rounded bg-muted px-2 py-0.5 text-xs">http://localhost:3008</code>
          </div>
          <p className="text-muted-foreground">
            Load the extension from <code className="rounded bg-muted px-1 py-0.5 text-xs">apps/extension/dist</code> as an unpacked extension in Chrome.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
