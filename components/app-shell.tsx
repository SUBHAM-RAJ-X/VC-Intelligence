import { Sidebar } from "@/components/sidebar";
import { Header } from "@/components/header";
import { CompanyList } from "@/components/company-list";

export function AppShell() {
  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content">
        <Header />
        <div className="content">
          <CompanyList />
        </div>
      </main>
    </div>
  );
}
