import TeamProfileNavigationShell, { TeamProfileNavigationMain } from "@/components/team/TeamProfileNavigationShell";
import { Suspense } from "react";
import NavBar from "@/components/shared/NavBar";
import TeamThemeProvider from "@/components/shared/TeamThemeProvider";
import SupabasePlayerSync from "@/components/shared/SupabasePlayerSync";
import CommercialLifecycle from "@/components/commercial/CommercialLifecycle";
import CareerGuard from "@/components/shared/CareerGuard";
import InternationalLifecycle from "@/components/shared/InternationalLifecycle";
import ProfilePreloader from "@/components/shared/ProfilePreloader";
import DeveloperActivityLifecycle from "@/components/shared/DeveloperActivityLifecycle";

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <CareerGuard>
      <TeamThemeProvider>
        <SupabasePlayerSync />
        <CommercialLifecycle />
        <InternationalLifecycle />
        <DeveloperActivityLifecycle />
        <ProfilePreloader />
        <TeamProfileNavigationShell>
          <Suspense fallback={<div className="app-navbar-placeholder h-12 border-b-2 border-border bg-surface shrink-0" />}>
            <NavBar />
          </Suspense>
          <TeamProfileNavigationMain>{children}</TeamProfileNavigationMain>
        </TeamProfileNavigationShell>
      </TeamThemeProvider>
    </CareerGuard>
  );
}
