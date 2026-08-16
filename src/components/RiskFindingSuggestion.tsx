'use client';

import { useState } from 'react';
import { Dialog, DialogOverlay, DialogContent, DialogHeader, DialogTitle, DialogButton, DialogFooter } from '@radix-ui/react-dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui';
import { cn } from '@/lib/utils';

type Finding = {
  path: string;
  status: string;
  language: string;
  linesAdded: number;
  linesRemoved: number;
  symbols: any[];
  symbolAnalysisMessage?: string;
};

export default function RiskFindingSuggestion({ finding, onClose, onApply }: {
  finding: Finding;
  onClose: () => void;
  onApply: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  const open = () => setIsOpen(true);

  if (!isOpen) return null;

  // Mock diff content based on the first symbol's body
  const originalSnippet = finding.symbols?.[0]?.body?.slice(0, 150).join(' ') ?? '...';
  const fixedSnippet = finding.symbols?.[0]?.body?.replace(/risky|dangerous|exposed|vulnerable/i, 'safe') ?? '...';
  const explanation = finding.symbolAnalysisMessage ?? 'A potential risk has been identified.';

  return (
    <Dialog open={isOpen} onOpenChange={(open) => setIsOpen(open)} portal>
      <DialogOverlay />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{finding.path}</DialogTitle>
        </DialogHeader>

        <Card className="space-y-4">
          <CardContent>
            <p className="text-sm text-muted-foreground">
              <strong>Status:</strong> {finding.status}
            </p>
            <p className="text-sm text-muted-foreground">
              <strong>Lines Added:</strong> {finding.linesAdded} <strong>Lines Removed:</strong> {finding.linesRemoved}
            </p>

            <p className="text-sm font-medium">Explanation:</p>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{explanation}</p>

            {/* Original Code */}
            <div className="bg-gray-100 dark:bg-gray-800 p-3 rounded-md">
              <p className="font-medium text-base">Original Code</p>
              <pre className="mt-1 text-xs bg-gray-50 dark:bg-gray-700 p-2 rounded overflow-x-auto">
                {originalSnippet}
              </pre>
            </div>

            {/* Suggested Fix */}
            <div className="bg-green-100 dark:bg-green-900 p-3 rounded-md">
              <p className="font-medium text-base">Suggested Fix</p>
              <pre className="mt-1 text-xs bg-green-50 dark:bg-green-800 p-2 rounded overflow-x-auto">
                {fixedSnippet}
              </pre>
            </div>

            <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">
              {explanation}
            </p>
          </CardContent>
        </Card>
      </DialogContent>

      <DialogFooter className="flex justify-end gap-2">
        <Button onClick={onApply} className="bg-primary text-primary-foreground">
          Apply Fix
        </Button>
        <Button onClick={onClose} className="border border-destructive/50 hover:bg-destructive/50">
          Reject
        </Button>
      </DialogFooter>
    </Dialog>
  );
}