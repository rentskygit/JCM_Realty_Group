import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
export function AccessPending() {
  return (
    <div role="status" aria-label="Loading access management">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="mt-7 h-72 w-full" />
    </div>
  );
}
export function AccessError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div role="alert">
      <h1 className="text-2xl">Access management unavailable</h1>
      <p className="mt-3 text-muted-foreground">
        {error instanceof Error ? error.message : "Couldn't verify access"}
      </p>
      <Button
        className="mt-6"
        onClick={async () => {
          await router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}
