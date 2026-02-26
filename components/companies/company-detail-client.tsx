"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Company } from "@/lib/types";
import { estimateEmployees } from "@/lib/company-utils";
import { useToast } from "@/context/toast-context";
import {
  addCompanyToList,
  createList,
  loadEnrichmentByCompanyId,
  loadLists,
  loadNotes,
  saveEnrichment,
  saveLists,
  saveNotes,
  upsertNote,
  type CompanyList,
  type StoredEnrichment
} from "@/lib/storage";
import { Button } from "@/components/ui/button";

function toAbsoluteWebsite(url: string) {
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `https://${url}`;
}

function errorMessageFromResponse(status: number, payload: unknown) {
  const data = payload as {
    error?: string;
    retryAfterMs?: number;
    pages?: Array<{ error?: { code?: string } }>;
  };

  if (status === 429) {
    const retrySeconds = data.retryAfterMs ? Math.ceil(data.retryAfterMs / 1000) : 30;
    return `Too many enrichment requests for this company. Try again in ${retrySeconds}s.`;
  }

  if (status === 502) {
    const codes = (data.pages || []).map((page) => page.error?.code);
    if (codes.includes("ACCESS_DENIED")) return "Website access was blocked or paywalled. Try again later.";
    if (codes.includes("TIMEOUT")) return "Enrichment timed out while scraping. Please retry.";
    return "Scraping failed across target pages. Please retry in a moment.";
  }

  return data.error || "Enrichment failed due to a network or service issue.";
}

export function CompanyDetailClient({ company }: { company: Company }) {
  const { showToast } = useToast();
  const [lists, setLists] = useState<CompanyList[]>([]);
  const [showListPicker, setShowListPicker] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [note, setNote] = useState("");
  const [noteUpdatedAt, setNoteUpdatedAt] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [enrichment, setEnrichment] = useState<StoredEnrichment | null>(null);
  const [enrichmentLoading, setEnrichmentLoading] = useState(false);
  const [enrichmentError, setEnrichmentError] = useState<string | null>(null);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number | null>(null);

  useEffect(() => {
    const existingLists = loadLists();
    setLists(existingLists);

    const companyNote = loadNotes().find((item) => item.companyId === company.id);
    if (companyNote) {
      setNote(companyNote.text);
      setNoteUpdatedAt(companyNote.updatedAt);
    }

    const cachedEnrichment = loadEnrichmentByCompanyId(company.id);
    setEnrichment(cachedEnrichment);
  }, [company.id]);

  useEffect(() => {
    const onKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowListPicker(false);
      }
    };

    window.addEventListener("keydown", onKeydown);
    return () => window.removeEventListener("keydown", onKeydown);
  }, []);

  const employeeCount = useMemo(() => estimateEmployees(company), [company]);

  const handleSaveNote = () => {
    const updated = upsertNote(loadNotes(), company.id, note);
    saveNotes(updated);
    const saved = updated.find((item) => item.companyId === company.id);
    setNoteUpdatedAt(saved?.updatedAt ?? null);
    setStatusMessage("Note saved");
    showToast("Note saved", "success");
  };

  const handleAddToList = (listId: string) => {
    const updated = addCompanyToList(loadLists(), listId, company.id);
    saveLists(updated);
    setLists(updated);
    setStatusMessage("Company saved to list");
    setShowListPicker(false);
    showToast("Company saved to list", "success");
  };

  const handleCreateList = () => {
    const trimmed = newListName.trim();
    if (!trimmed) return;
    const nextList = createList(trimmed, company.id);
    const updated = [nextList, ...loadLists()];
    saveLists(updated);
    setLists(updated);
    setNewListName("");
    setStatusMessage(`List "${trimmed}" created`);
    setShowListPicker(false);
    showToast(`Created list "${trimmed}"`, "success");
  };

  const handleEnrich = async (forceRefresh = false) => {
    if (cooldownUntilMs && Date.now() < cooldownUntilMs) {
      const remainingSeconds = Math.max(1, Math.ceil((cooldownUntilMs - Date.now()) / 1000));
      const message = `Too many enrichment requests for this company. Try again in ${remainingSeconds}s.`;
      setEnrichmentError(message);
      showToast(message, "error");
      return;
    }

    if (enrichment && !forceRefresh) {
      setStatusMessage("Already enriched");
      showToast("Already enriched", "success");
      return;
    }

    setEnrichmentLoading(true);
    setEnrichmentError(null);

    try {
      const response = await fetch("/api/enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: company.id,
          companyName: company.name,
          url: toAbsoluteWebsite(company.website),
          forceRefresh
        })
      });
      const payload = (await response.json()) as StoredEnrichment | { error?: string; retryAfterMs?: number };

      if (!response.ok) {
        const message = errorMessageFromResponse(response.status, payload);
        setEnrichmentError(message);
        showToast(message, "error");

        if (response.status === 429) {
          const retryAfterMs = (payload as { retryAfterMs?: number }).retryAfterMs;
          if (retryAfterMs && retryAfterMs > 0) {
            setCooldownUntilMs(Date.now() + retryAfterMs);
          }
        }
        return;
      }

      const value = payload as StoredEnrichment;
      setEnrichment(value);
      saveEnrichment(value);
      setCooldownUntilMs(null);
      setStatusMessage(forceRefresh ? "Enrichment refreshed" : "Enrichment complete");
      showToast(forceRefresh ? "Enrichment refreshed" : "Enrichment complete", "success");
    } catch {
      setEnrichmentError("Network error while enriching. Check your connection and retry.");
      showToast("Network error while enriching", "error");
    } finally {
      setEnrichmentLoading(false);
    }
  };

  return (
    <div className="detail-page">
      <div className="detail-card">
        <div className="detail-head">
          <div>
            <Link href="/companies" className="back-link">
              Back to companies
            </Link>
            <h1>{company.name}</h1>
            <a href={toAbsoluteWebsite(company.website)} target="_blank" rel="noreferrer">
              {company.website}
            </a>
          </div>
          <div className="detail-actions">
            <div className="list-picker-wrap">
              <Button onClick={() => setShowListPicker((prev) => !prev)}>Save to List</Button>
              {showListPicker && (
                <div className="list-picker">
                  <p>Existing lists</p>
                  {lists.length === 0 ? (
                    <span className="muted-text">No lists yet</span>
                  ) : (
                    <div className="list-options">
                      {lists.map((list) => {
                        const exists = list.companyIds.includes(company.id);
                        return (
                          <button
                            key={list.id}
                            className="list-option-btn"
                            type="button"
                            disabled={exists}
                            onClick={() => handleAddToList(list.id)}
                          >
                            {list.name}
                            <span>{exists ? "Added" : `${list.companyIds.length} companies`}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="new-list-inline">
                    <input
                      className="input"
                      value={newListName}
                      onChange={(event) => setNewListName(event.target.value)}
                      placeholder="Create new list"
                      aria-label="New list name"
                    />
                    <Button onClick={handleCreateList}>Create</Button>
                  </div>
                </div>
              )}
            </div>
            <div className="enrich-actions">
              <Button onClick={() => handleEnrich(false)} disabled={enrichmentLoading || (cooldownUntilMs ? Date.now() < cooldownUntilMs : false)}>
                {enrichmentLoading ? "Enriching..." : "Enrich"}
              </Button>
              <Button onClick={() => handleEnrich(true)} variant="ghost" disabled={enrichmentLoading || (cooldownUntilMs ? Date.now() < cooldownUntilMs : false)}>
                Refresh
              </Button>
            </div>
            <span className="muted-text">
              {enrichment?.scrapedAt ? `Last enriched ${new Date(enrichment.scrapedAt).toLocaleString()}` : "Not enriched yet"}
            </span>
          </div>
        </div>

        {statusMessage && <p className="status-text">{statusMessage}</p>}
        {enrichmentError && <p className="error-text">{enrichmentError}</p>}

        <section className="description-card">
          <h2>Description</h2>
          <p>{company.description}</p>
        </section>

        <section className="detail-metadata-grid">
          <Meta label="Founded" value={String(company.foundedYear)} />
          <Meta label="Funding" value={company.funding} />
          <Meta label="Employees" value={`${employeeCount}`} />
          <Meta label="Location" value={company.location} />
        </section>

        <section className="notes-section">
          <h2>Notes</h2>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Add company notes..."
            className="notes-textarea"
          />
          <div className="notes-actions">
            <Button onClick={handleSaveNote}>Save Note</Button>
            <span className="muted-text">
              {noteUpdatedAt ? `Last updated ${new Date(noteUpdatedAt).toLocaleString()}` : "No saved notes yet"}
            </span>
          </div>
        </section>

        <section className="signals-section">
          <h2>Signals Timeline</h2>
          {!enrichment ? (
            <div className="empty-signals">Run enrichment to generate summary, keywords, and derived signals.</div>
          ) : (
            <div className="signals-results">
              <article className="signal-card">
                <span className="signal-time">Summary</span>
                <p>{enrichment.insights.summary}</p>
              </article>

              <article className="signal-card">
                <span className="signal-time">What They Do</span>
                <ul className="signal-list">
                  {enrichment.insights.whatTheyDo.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              </article>

              <article className="signal-card">
                <span className="signal-time">Keywords</span>
                <div className="tags">
                  {enrichment.insights.keywords.map((keyword) => (
                    <span key={keyword} className="badge">
                      {keyword}
                    </span>
                  ))}
                </div>
              </article>

              <article className="signal-card">
                <span className="signal-time">Derived Signals</span>
                <div className="derived-grid">
                  <SignalFlag label="Careers page exists" value={enrichment.insights.derivedSignals.careersPageExists} />
                  <SignalFlag label="Recent blog post" value={enrichment.insights.derivedSignals.recentBlogPost} />
                  <SignalFlag label="Changelog present" value={enrichment.insights.derivedSignals.changelogPresent} />
                  <SignalFlag label="Hiring signals" value={enrichment.insights.derivedSignals.hiringSignals} />
                </div>
              </article>

              <article className="signal-card">
                <div className="sources-head">
                  <span className="signal-time">Sources</span>
                  <span className="muted-text">LLM: {enrichment.modelProvider}</span>
                </div>
                <div className="sources-list">
                  {enrichment.sources.map((source) => (
                    <a key={`${source.url}-${source.source}`} href={source.url} target="_blank" rel="noreferrer" className="source-item">
                      <span>{source.source}</span>
                      <span>{new Date(source.fetchedAt).toLocaleString()}</span>
                    </a>
                  ))}
                </div>
              </article>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="meta-item">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function SignalFlag({ label, value }: { label: string; value: boolean }) {
  return (
    <div className={`signal-flag ${value ? "positive" : "negative"}`}>
      <span>{label}</span>
      <strong>{value ? "Yes" : "No"}</strong>
    </div>
  );
}
