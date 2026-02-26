"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Sidebar } from "@/components/sidebar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAppContext } from "@/context/app-context";
import { useToast } from "@/context/toast-context";
import { allCompanies } from "@/lib/companies";
import { inFundingBucket, parseFundingToMillions, type FundingBucket } from "@/lib/company-utils";
import {
  addCompanyToList,
  createList,
  loadLists,
  loadSavedSearches,
  saveLists,
  saveSavedSearches,
  upsertSavedSearch,
  type CompanyList
} from "@/lib/storage";
import type { Company } from "@/lib/types";

type SortField = "name" | "industry" | "stage" | "location" | "funding";
type SortOrder = "asc" | "desc";

const PAGE_SIZE = 10;

const fundingOptions: { label: string; value: FundingBucket }[] = [
  { label: "Up to $10M", value: "0-10" },
  { label: "$10M-$30M", value: "10-30" },
  { label: "$30M-$70M", value: "30-70" },
  { label: "$70M+", value: "70+" }
];

function uniqueValues(selector: (company: Company) => string): string[] {
  return Array.from(new Set(allCompanies.map(selector))).sort((a, b) => a.localeCompare(b));
}

const industryOptions = uniqueValues((company) => company.industry);
const stageOptions = uniqueValues((company) => company.stage);
const locationOptions = uniqueValues((company) => company.location);
const tagOptions = Array.from(new Set(allCompanies.flatMap((company) => company.tags))).sort((a, b) => a.localeCompare(b));

function parseMulti(value: string | null): string[] {
  if (!value) return [];
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function buildQueryString(current: { toString: () => string }, updates: Record<string, string | null>) {
  const next = new URLSearchParams(current.toString());
  Object.entries(updates).forEach(([key, value]) => {
    if (!value) next.delete(key);
    else next.set(key, value);
  });
  return next.toString();
}

function buildSearchLabel(q: string, count: number) {
  if (q.trim()) return `Search: "${q.trim()}"`;
  return `Filtered search (${count} filters)`;
}

function download(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function toCSV(companies: Company[]) {
  const headers = ["id", "name", "website", "industry", "stage", "location", "funding"];
  return [headers, ...companies.map((company) => headers.map((header) => String(company[header as keyof Company] || "")))]
    .map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function CompaniesPageClient() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { showToast } = useToast();
  const { setActiveSection, toggleMobileSidebar } = useAppContext();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [lists, setLists] = useState<CompanyList[]>([]);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [newListName, setNewListName] = useState("");

  useEffect(() => {
    setActiveSection("Companies");
    setLists(loadLists());
  }, [setActiveSection]);

  const q = searchParams.get("q") ?? "";
  const industries = parseMulti(searchParams.get("industry"));
  const stages = parseMulti(searchParams.get("stage"));
  const locations = parseMulti(searchParams.get("location"));
  const tags = parseMulti(searchParams.get("tags"));
  const funding = parseMulti(searchParams.get("funding")) as FundingBucket[];
  const sort = (searchParams.get("sort") as SortField | null) ?? "name";
  const order = (searchParams.get("order") as SortOrder | null) ?? "asc";
  const pageFromQuery = Number.parseInt(searchParams.get("page") ?? "1", 10);

  const filtered = useMemo(() => {
    const qLower = q.trim().toLowerCase();

    return allCompanies.filter((company) => {
      const searchMatch =
        qLower.length === 0 ||
        [company.name, company.description, company.industry].join(" ").toLowerCase().includes(qLower);

      const industryMatch = industries.length === 0 || industries.includes(company.industry);
      const stageMatch = stages.length === 0 || stages.includes(company.stage);
      const locationMatch = locations.length === 0 || locations.includes(company.location);
      const tagMatch = tags.length === 0 || tags.every((tag) => company.tags.includes(tag));
      const fundingMatch = funding.length === 0 || funding.some((bucket) => inFundingBucket(company, bucket));

      return searchMatch && industryMatch && stageMatch && locationMatch && tagMatch && fundingMatch;
    });
  }, [funding, industries, locations, q, stages, tags]);

  const sorted = useMemo(() => {
    const sortedData = [...filtered];
    sortedData.sort((left, right) => {
      const leftValue =
        sort === "funding" ? parseFundingToMillions(left.funding) : left[sort].toString().toLowerCase();
      const rightValue =
        sort === "funding" ? parseFundingToMillions(right.funding) : right[sort].toString().toLowerCase();

      if (leftValue < rightValue) return order === "asc" ? -1 : 1;
      if (leftValue > rightValue) return order === "asc" ? 1 : -1;
      return 0;
    });
    return sortedData;
  }, [filtered, order, sort]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Number.isNaN(pageFromQuery) ? 1 : Math.min(Math.max(pageFromQuery, 1), pageCount);
  const paginated = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selectedCompanies = allCompanies.filter((company) => selectedIds.includes(company.id));
  const pageSelectedIds = paginated.map((company) => company.id);
  const allPageSelected = pageSelectedIds.length > 0 && pageSelectedIds.every((id) => selectedIds.includes(id));

  const replaceQuery = (updates: Record<string, string | null>, resetPage = false) => {
    const queryString = buildQueryString(searchParams, {
      ...updates,
      ...(resetPage ? { page: "1" } : {})
    });
    router.replace(`${pathname}${queryString ? `?${queryString}` : ""}`, { scroll: false });
  };

  const toggleMultiSelect = (key: string, value: string, selected: string[]) => {
    const nextValues = selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value];
    replaceQuery({ [key]: nextValues.length > 0 ? nextValues.join(",") : null }, true);
  };

  const changeSort = (field: SortField) => {
    if (sort === field) {
      replaceQuery({ order: order === "asc" ? "desc" : "asc" }, true);
      return;
    }
    replaceQuery({ sort: field, order: "asc" }, true);
  };

  const toggleRowSelection = (companyId: string) => {
    setSelectedIds((current) =>
      current.includes(companyId) ? current.filter((id) => id !== companyId) : [...current, companyId]
    );
  };

  const toggleSelectPage = () => {
    setSelectedIds((current) => {
      if (allPageSelected) return current.filter((id) => !pageSelectedIds.includes(id));
      return Array.from(new Set([...current, ...pageSelectedIds]));
    });
  };

  const addSelectedToList = (listId: string) => {
    let updated = loadLists();
    selectedIds.forEach((companyId) => {
      updated = addCompanyToList(updated, listId, companyId);
    });
    saveLists(updated);
    setLists(updated);
    setBulkModalOpen(false);
    showToast(`${selectedIds.length} companies added to list`, "success");
  };

  const createListAndAdd = () => {
    const name = newListName.trim();
    if (!name) return;
    const next = createList(name);
    let updated = [next, ...loadLists()];
    selectedIds.forEach((companyId) => {
      updated = addCompanyToList(updated, next.id, companyId);
    });
    saveLists(updated);
    setLists(updated);
    setNewListName("");
    setBulkModalOpen(false);
    showToast(`Created "${name}" and added ${selectedIds.length} companies`, "success");
  };

  useEffect(() => {
    const searchableParams = new URLSearchParams(searchParams.toString());
    searchableParams.delete("page");
    const queryString = searchableParams.toString();
    if (!queryString) return;

    const nonEmptyFilterCount = [industries, stages, locations, tags, funding].filter((items) => items.length > 0).length;
    const label = buildSearchLabel(q, nonEmptyFilterCount);

    const timer = window.setTimeout(() => {
      const updated = upsertSavedSearch(loadSavedSearches(), queryString, label);
      saveSavedSearches(updated);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [funding, industries, locations, q, searchParams, stages, tags]);

  useEffect(() => {
    const onKeydown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typingInInput =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.getAttribute("contenteditable") === "true";

      if (event.key === "/" && !typingInInput) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }

      if (event.key === "Escape") {
        setBulkModalOpen(false);
      }
    };

    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, []);

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content">
        <header className="header">
          <div className="header-left">
            <Button variant="ghost" className="mobile-menu-btn" onClick={toggleMobileSidebar} aria-label="Open menu">
              Menu
            </Button>
            <h1 className="title">Companies</h1>
          </div>
          <div className="header-search">
            <Input
              ref={searchInputRef}
              value={q}
              onChange={(event) => replaceQuery({ q: event.target.value || null }, true)}
              placeholder='Search by name, description, or industry ("/" shortcut)'
              aria-label="Search companies"
            />
          </div>
        </header>

        <div className="content companies-content">
          <section className="filters-grid">
            <FilterGroup
              title="Industry"
              options={industryOptions}
              selected={industries}
              onToggle={(value) => toggleMultiSelect("industry", value, industries)}
            />
            <FilterGroup
              title="Stage"
              options={stageOptions}
              selected={stages}
              onToggle={(value) => toggleMultiSelect("stage", value, stages)}
            />
            <FilterGroup
              title="Location"
              options={locationOptions}
              selected={locations}
              onToggle={(value) => toggleMultiSelect("location", value, locations)}
            />
            <FilterGroup
              title="Funding"
              options={fundingOptions.map((option) => option.label)}
              selected={funding.map((value) => fundingOptions.find((option) => option.value === value)?.label ?? value)}
              onToggle={(label) => {
                const value = fundingOptions.find((option) => option.label === label)?.value;
                if (value) toggleMultiSelect("funding", value, funding);
              }}
            />
            <FilterGroup title="Tags" options={tagOptions} selected={tags} onToggle={(value) => toggleMultiSelect("tags", value, tags)} />
          </section>

          <section className="table-wrap">
            <div className="results-toolbar">
              <p className="results-meta">{sorted.length} results</p>
              <div className="bulk-actions">
                <Button variant="ghost" onClick={toggleSelectPage}>
                  {allPageSelected ? "Unselect page" : "Select page"}
                </Button>
                <Button disabled={selectedIds.length === 0} onClick={() => setBulkModalOpen(true)}>
                  Bulk actions ({selectedIds.length})
                </Button>
              </div>
            </div>
            {sorted.length === 0 ? (
              <div className="empty-table">
                <h2>No companies found</h2>
                <p>Try clearing a few filters or broadening your search terms.</p>
                <Button
                  onClick={() =>
                    replaceQuery({
                      q: null,
                      industry: null,
                      stage: null,
                      location: null,
                      tags: null,
                      funding: null,
                      sort: null,
                      order: null,
                      page: null
                    })
                  }
                >
                  Reset filters
                </Button>
              </div>
            ) : (
              <>
                <table className="companies-table">
                  <thead>
                    <tr>
                      <th>Select</th>
                      <SortableHead label="Name" field="name" activeSort={sort} order={order} onSort={changeSort} />
                      <SortableHead label="Industry" field="industry" activeSort={sort} order={order} onSort={changeSort} />
                      <SortableHead label="Stage" field="stage" activeSort={sort} order={order} onSort={changeSort} />
                      <SortableHead label="Location" field="location" activeSort={sort} order={order} onSort={changeSort} />
                      <SortableHead label="Funding" field="funding" activeSort={sort} order={order} onSort={changeSort} />
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map((company) => (
                      <tr key={company.id} onClick={() => router.push(`/companies/${company.id}`)} className="clickable-row">
                        <td data-label="Select" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(company.id)}
                            onChange={() => toggleRowSelection(company.id)}
                            aria-label={`Select ${company.name}`}
                          />
                        </td>
                        <td data-label="Name">{company.name}</td>
                        <td data-label="Industry">{company.industry}</td>
                        <td data-label="Stage">{company.stage}</td>
                        <td data-label="Location">{company.location}</td>
                        <td data-label="Funding">{company.funding}</td>
                        <td data-label="Actions">
                          <div className="table-actions">
                            <Link href={`/companies/${company.id}`} className="table-link" onClick={(event) => event.stopPropagation()}>
                              View
                            </Link>
                            <button
                              className="table-link muted"
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                toggleRowSelection(company.id);
                                showToast(`${company.name} ${selectedIds.includes(company.id) ? "removed from" : "added to"} selection`);
                              }}
                            >
                              {selectedIds.includes(company.id) ? "Unselect" : "Select"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="pagination">
                  <Button onClick={() => replaceQuery({ page: String(page - 1) })} disabled={page <= 1} variant="ghost">
                    Previous
                  </Button>
                  <span>
                    Page {page} of {pageCount}
                  </span>
                  <Button onClick={() => replaceQuery({ page: String(page + 1) })} disabled={page >= pageCount} variant="ghost">
                    Next
                  </Button>
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      {bulkModalOpen && (
        <div className="modal-backdrop" onClick={() => setBulkModalOpen(false)}>
          <div className="bulk-modal" onClick={(event) => event.stopPropagation()}>
            <h2>Bulk actions</h2>
            <p>{selectedIds.length} selected companies</p>
            <div className="bulk-modal-actions">
              <Button
                onClick={() => {
                  download("selected-companies.csv", toCSV(selectedCompanies), "text/csv;charset=utf-8;");
                  showToast("CSV export generated", "success");
                }}
              >
                Export CSV
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  download("selected-companies.json", JSON.stringify(selectedCompanies, null, 2), "application/json;charset=utf-8;");
                  showToast("JSON export generated", "success");
                }}
              >
                Export JSON
              </Button>
            </div>
            <div className="bulk-list-section">
              <h3>Add to List</h3>
              <div className="list-options">
                {lists.length === 0 ? (
                  <span className="muted-text">No lists yet</span>
                ) : (
                  lists.map((list) => (
                    <button key={list.id} type="button" className="list-option-btn" onClick={() => addSelectedToList(list.id)}>
                      {list.name}
                      <span>{list.companyIds.length} companies</span>
                    </button>
                  ))
                )}
              </div>
              <div className="new-list-inline">
                <input
                  className="input"
                  placeholder="Create list and add selected"
                  value={newListName}
                  onChange={(event) => setNewListName(event.target.value)}
                />
                <Button onClick={createListAndAdd}>Create</Button>
              </div>
            </div>
            <Button variant="ghost" onClick={() => setBulkModalOpen(false)}>
              Close (Esc)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FilterGroup({
  title,
  options,
  selected,
  onToggle
}: {
  title: string;
  options: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="filter-group">
      <p>{title}</p>
      <div className="filter-options">
        {options.map((option) => (
          <label key={option} className="filter-option">
            <input type="checkbox" checked={selected.includes(option)} onChange={() => onToggle(option)} />
            <span>{option}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function SortableHead({
  label,
  field,
  activeSort,
  order,
  onSort
}: {
  label: string;
  field: SortField;
  activeSort: SortField;
  order: SortOrder;
  onSort: (field: SortField) => void;
}) {
  const icon = activeSort === field ? (order === "asc" ? " ^" : " v") : "";
  return (
    <th>
      <button type="button" className="sort-btn" onClick={() => onSort(field)}>
        {label}
        {icon}
      </button>
    </th>
  );
}
