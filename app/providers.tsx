"use client";

import type { ReactNode } from "react";
import { AppProvider } from "@/context/app-context";
import { ToastProvider } from "@/context/toast-context";
import { ToastRegion } from "@/components/ui/toast-region";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <ToastProvider>
        {children}
        <ToastRegion />
      </ToastProvider>
    </AppProvider>
  );
}
