import { Button } from '@/components/ui/button';

export function QueryError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div className="space-y-2">
      <p role="alert" className="text-destructive">
        {error.message}
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
