"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useAppContext } from "@/context/app-context";
import type { AppSection } from "@/lib/types";
import { Button } from "@/components/ui/button";

const navItems: { key: AppSection; icon: string; href: string }[] = [
  { key: "Companies", icon: "CO", href: "/companies" },
  { key: "Lists", icon: "LI", href: "/lists" },
  { key: "Saved", icon: "SV", href: "/saved" }
];

export function Sidebar() {
  const pathname = usePathname();
  const {
    setActiveSection,
    sidebarCollapsed,
    toggleSidebar,
    mobileSidebarOpen,
    closeMobileSidebar
  } = useAppContext();

  useEffect(() => {
    const matched = navItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
    if (matched) {
      setActiveSection(matched.key);
    }
    closeMobileSidebar();
  }, [pathname, setActiveSection, closeMobileSidebar]);

  return (
    <>
      <aside
        className={`sidebar ${sidebarCollapsed ? "collapsed" : ""} ${mobileSidebarOpen ? "mobile-open" : ""}`}
        aria-label="Primary"
      >
        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-mark">VC</span>
            {!sidebarCollapsed && <span className="brand-text">Intelligence</span>}
          </div>
          <Button
            onClick={toggleSidebar}
            variant="ghost"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? ">" : "<"}
          </Button>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.key}
                className={`nav-item ${active ? "active" : ""}`}
                href={item.href}
                onClick={() => setActiveSection(item.key)}
              >
                <span>{item.icon}</span>
                {!sidebarCollapsed && <span>{item.key}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      {mobileSidebarOpen && <button className="backdrop" onClick={closeMobileSidebar} aria-label="Close menu" />}
    </>
  );
}
