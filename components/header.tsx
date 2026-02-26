"use client";

import { useAppContext } from "@/context/app-context";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function Header() {
  const { searchQuery, setSearchQuery, toggleMobileSidebar, activeSection } = useAppContext();

  return (
    <header className="header">
      <div className="header-left">
        <Button variant="ghost" className="mobile-menu-btn" onClick={toggleMobileSidebar} aria-label="Open menu">
          Menu
        </Button>
        <h1 className="title">{activeSection}</h1>
      </div>
      <div className="header-search">
        <Input
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="Search companies, tags, industries..."
          aria-label="Global search"
        />
      </div>
    </header>
  );
}
