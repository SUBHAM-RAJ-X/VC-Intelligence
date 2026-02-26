"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Sidebar } from "@/components/sidebar";
import { Button } from "@/components/ui/button";
import { useAppContext } from "@/context/app-context";
import { useToast } from "@/context/toast-context";
import { allCompanies } from "@/lib/companies";
import { createList, listCompaniesForExport, loadLists, saveLists, type CompanyList } from "@/lib/storage";

function download(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function toCSV(list: CompanyList): string {
  const rows = listCompaniesForExport(list, allCompanies);
  const headers = ["id", "name", "website", "industry", "stage", "location", "funding"];
  const dataRows = rows.map((company) => [company.id, company.name, company.website, company.industry, company.stage, company.location, company.funding]);
  return [headers, ...dataRows]
    .map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function ListsPageClient() {
  const { setActiveSection, toggleMobileSidebar } = useAppContext();
  const { showToast } = useToast();
  const [lists, setLists] = useState<CompanyList[]>([]);
  const [newListName, setNewListName] = useState("");

  useEffect(() => {
    setActiveSection("Lists");
    setLists(loadLists());
  }, [setActiveSection]);

  const listsWithCounts = useMemo(
    () =>
      lists.map((list) => ({
        ...list,
        count: list.companyIds.length
      })),
    [lists]
  );

  const handleCreate = () => {
    const name = newListName.trim();
    if (!name) return;
    const updated = [createList(name), ...lists];
    setLists(updated);
    saveLists(updated);
    setNewListName("");
    showToast(`Created list "${name}"`, "success");
  };

  const handleDelete = (listId: string) => {
    const updated = lists.filter((list) => list.id !== listId);
    setLists(updated);
    saveLists(updated);
    showToast("List deleted", "info");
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
            <h1 className="title">Lists</h1>
          </div>
        </header>

        <div className="content lists-content">
          <section className="list-create">
            <input
              className="input"
              value={newListName}
              onChange={(event) => setNewListName(event.target.value)}
              placeholder="Create a new list"
            />
            <Button onClick={handleCreate}>Create List</Button>
          </section>

          {listsWithCounts.length === 0 ? (
            <section className="empty-table">
              <h2>No lists yet</h2>
              <p>Create your first list to start saving companies.</p>
            </section>
          ) : (
            <section className="lists-grid">
              {listsWithCounts.map((list) => {
                const companies = listCompaniesForExport(list, allCompanies);
                return (
                  <article key={list.id} className="list-card">
                    <div className="list-card-top">
                      <div>
                        <h2>{list.name}</h2>
                        <p>{list.count} companies</p>
                      </div>
                      <Button variant="ghost" onClick={() => handleDelete(list.id)}>
                        Delete
                      </Button>
                    </div>

                    <div className="list-preview">
                      {companies.length === 0 ? (
                        <span className="muted-text">No companies saved</span>
                      ) : (
                        companies.slice(0, 4).map((company) => (
                          <Link href={`/companies/${company.id}`} key={company.id} className="list-preview-item">
                            {company.name}
                          </Link>
                        ))
                      )}
                    </div>

                    <div className="export-actions">
                      <Button
                        onClick={() => {
                          download(`${list.name}.csv`, toCSV(list), "text/csv;charset=utf-8;");
                          showToast("CSV export generated", "success");
                        }}
                      >
                        Export CSV
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          download(
                            `${list.name}.json`,
                            JSON.stringify(companies, null, 2),
                            "application/json;charset=utf-8;"
                          );
                          showToast("JSON export generated", "success");
                        }}
                      >
                        Export JSON
                      </Button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
