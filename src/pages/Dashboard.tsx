import { useState, useMemo } from 'react';
import { modules as discoveredModules } from '../.generated/mockup-components';
import { useToast } from '@/hooks/use-toast';
import { useIngestProject } from '@/lib/api-client-react';
import { cn } from '@/lib/utils';
import RiskFindingSuggestion from '@/components/RiskFindingSuggestion';
import Button from '@/components/ui/button';
import { GitCompareArrows } from 'lucide-react';

function Dashboard() {
  // Mock ingest result for demonstration; in a real app this would come from useIngestProject
  const mockResult = {
    projectName: 'Sample Project',
    current: {
      label: 'Current version',
      summary: {
        projectName: 'Sample Project',
        fileCount: 2,
        totalBytes: 52,
        languages: ['JavaScript', 'TypeScript'],
        files: [
          { path: 'app.ts', size: 33, language: 'TypeScript' },
          { path: 'index.js', size: 19, language: 'JavaScript' },
        ],
        folders: [],
      },
    },
    previous: null,
    changes: {
      fileChanges: [
        {
          path: 'app.ts',
          status: 'modified',
          language: 'TypeScript',
          previousSize: 33,
          currentSize: 33,
          linesAdded: 5,
          linesRemoved: 2,
          symbols: [
            {
              name: 'someFunction',
              kind: 'function',
              change: 'modified',
              body: 'function riskyCode() {\\n  // does something unsafe\\n  return data;\\n}',
            },
          ],
          symbolAnalysisAvailable: true,
          symbolAnalysisMessage: 'Potential security vulnerability detected in riskyCode.',
        },
      ],
    },
    createdAt: '2026-08-13T17:06:53.834660+00:00',
  };

  const findings = useMemo(() => {
    return mockResult?.changes?.fileChanges ?? [];
  }, [mockResult]);

  const [editingFinding, setEditingFinding] = useState<string | null>(null);
  const fixedFindings = useState<Set<string>>(new Set());

  const remainingRisk = findings.filter((f) => !fixedFindings.get(f.path)).length;

  const handleApplyFix = (path: string) => {
    const newFixed = new Set(fixedFindings);
    newFixed.add(path);
    // In a real app you would update state that persists across renders
    console.log('Applied fix for', path);
  };

  return (
    <div className="rg-grid min-h-[100dvh]">
      {/* Header and main content would be here – omitted for brevity */}

      <aside className="space-y-4 lg:pt-[180px]">
        {/* Existing dashboard UI ... */}

        {/* Risk Findings Section */}
        <div className="rounded-xl border border-accent/30 bg-accent/7 p-4" data-testid="risk-findings-section">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent">
              <GitCompareArrows size={16} />
            </div>
            <div>
              <h3 className="text-sm font-bold">Risk Findings</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {remainingRisk} potential issue{remainingRisk !== 1 ? 's' : ''} identified.
              </p>
            </div>
          </div>

          {findings.length > 0 ? (
            <div className="mt-4 space-y-4">
              {findings.map((finding) => (
                <div key={finding.path} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{finding.path}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {finding.status} • {finding.linesAdded} added, {finding.linesRemoved} removed
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      className="ml-2"
                      onClick={() => setEditingFinding(finding.path)}
                    >
                      Suggest Fix
                    </Button>
                  </div>

                  {/* Show suggestion dialog if this finding is being edited */}
                  {editingFinding === finding.path && (
                    <RiskFindingSuggestion
                      finding={finding}
                      onClose={() => setEditingFinding(null)}
                      onApply={handleApplyFix}
                    />
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No risk findings at this time.</p>
          )}
        </div>

        {/* Risk score display */}
        <div className="mt-6">
          <p className="text-sm text-muted-foreground">
            Overall risk score: <strong className="text-accent">{remainingRisk}</strong>
          </p>
        </div>
      </aside>
    </div>
  );
}