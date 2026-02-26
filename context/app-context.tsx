"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode
} from "react";
import type { AppSection } from "@/lib/types";

type AppState = {
  activeSection: AppSection;
  searchQuery: string;
  sidebarCollapsed: boolean;
  mobileSidebarOpen: boolean;
  setActiveSection: (section: AppSection) => void;
  setSearchQuery: (value: string) => void;
  toggleSidebar: () => void;
  toggleMobileSidebar: () => void;
  closeMobileSidebar: () => void;
};

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [activeSection, setActiveSection] = useState<AppSection>("Companies");
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  const toggleMobileSidebar = useCallback(() => {
    setMobileSidebarOpen((prev) => !prev);
  }, []);

  const closeMobileSidebar = useCallback(() => {
    setMobileSidebarOpen(false);
  }, []);

  const value = useMemo(
    () => ({
      activeSection,
      searchQuery,
      sidebarCollapsed,
      mobileSidebarOpen,
      setActiveSection,
      setSearchQuery,
      toggleSidebar,
      toggleMobileSidebar,
      closeMobileSidebar
    }),
    [activeSection, searchQuery, sidebarCollapsed, mobileSidebarOpen, toggleSidebar, toggleMobileSidebar, closeMobileSidebar]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useAppContext must be used inside AppProvider");
  }
  return context;
}
