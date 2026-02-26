"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function CompaniesError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="route-error">
      <h1>Unable to load companies</h1>
      <p>Please retry. If the issue persists, check your filters and network connectivity.</p>
      <Button onClick={reset}>Retry</Button>
    </div>
  );
}
