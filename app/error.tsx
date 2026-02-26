"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="route-error">
      <h1>Something went wrong</h1>
      <p>We could not load this page. Try again or return to Companies.</p>
      <div className="error-actions">
        <Button onClick={reset}>Try again</Button>
        <Link href="/companies" className="table-link">
          Go to Companies
        </Link>
      </div>
    </div>
  );
}
