"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Sidebar } from "@/components/sidebar";
import { Button } from "@/components/ui/button";
import { useAppContext } from "@/context/app-context";
import { useToast } from "@/context/toast-context";
import { loadSavedSearches, saveSavedSearches, type SavedSearch } from "@/lib/storage";

export function SavedPageClient() {
  const { setActiveSection, toggleMobileSidebar } = useAppContext();
  const { showToast } = useToast();
  const [searches, setSearches] = useState<SavedSearch[]>([]);

  useEffect(() => {
    setActiveSection("Saved");
    setSearches(loadSavedSearches());
  }, [setActiveSection]);

  const handleClear = () => {
    saveSavedSearches([]);
    setSearches([]);
    showToast("Saved searches cleared", "info");
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content">
        <header className="header">
          <div className="header-left">
            <Button variant="ghost" className="mobile-menu-btn" onClick={toggleMobileSidebar} aria-label="Open menu">
              Menu
            </Button>
            <h1 className="title">Saved Searches</h1>
          </div>
          {searches.length > 0 && (
            <Button variant="ghost" onClick={handleClear}>
              Clear All
            </Button>
          )}
        </header>

        <div className="content">
          {searches.length === 0 ? (
            <section className="empty-table">
              <h2>No saved searches</h2>
              <p>Run searches on the Companies page and they will appear here.</p>
            </section>
          ) : (
            <section className="saved-grid">
              {searches.map((search) => (
                <article key={search.id} className="saved-card">
                  <h2>{search.label}</h2>
                  <p>Saved {new Date(search.createdAt).toLocaleString()}</p>
                  <code className="saved-query">/companies?{search.queryString}</code>
                  <div>
                    <Link href={`/companies?${search.queryString}`} className="table-link">
                      Re-run search
                    </Link>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
