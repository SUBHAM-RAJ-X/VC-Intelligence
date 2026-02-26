"use client";

import { useMemo } from "react";
import { useAppContext } from "@/context/app-context";
import { allCompanies } from "@/lib/companies";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function CompanyList() {
  const { searchQuery, activeSection } = useAppContext();

  const filteredCompanies = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    if (!normalizedQuery) return allCompanies;

    return allCompanies.filter((company) => {
      const haystack = [
        company.name,
        company.description,
        company.industry,
        company.stage,
        company.location,
        company.tags.join(" ")
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [searchQuery]);

  if (activeSection !== "Companies") {
    return (
      <Card className="empty-state">
        <h2>{activeSection}</h2>
        <p>This section is wired into global navigation and ready for feature-specific content.</p>
      </Card>
    );
  }

  return (
    <section>
      <div className="results-meta">
        <p>{filteredCompanies.length} companies</p>
      </div>
      <div className="company-grid">
        {filteredCompanies.map((company) => (
          <Card key={company.id}>
            <div className="card-head">
              <h2>{company.name}</h2>
              <a href={`https://${company.website}`} target="_blank" rel="noreferrer">
                {company.website}
              </a>
            </div>
            <p>{company.description}</p>
            <div className="company-meta">
              <span>{company.industry}</span>
              <span>{company.stage}</span>
              <span>{company.location}</span>
              <span>{company.funding} raised</span>
              <span>Founded {company.foundedYear}</span>
            </div>
            <div className="tags">
              {company.tags.map((tag) => (
                <Badge key={`${company.id}-${tag}`}>{tag}</Badge>
              ))}
            </div>
          </Card>
        ))}
      </div>
    </section>
  );
}
