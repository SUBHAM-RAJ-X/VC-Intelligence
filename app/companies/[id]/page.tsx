import { notFound } from "next/navigation";
import { CompanyDetailClient } from "@/components/companies/company-detail-client";
import { allCompanies } from "@/lib/companies";

export default function CompanyDetailPage({ params }: { params: { id: string } }) {
  const company = allCompanies.find((item) => item.id === params.id);
  if (!company) notFound();

  return <CompanyDetailClient company={company} />;
}
