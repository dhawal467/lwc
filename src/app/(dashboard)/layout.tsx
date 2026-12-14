import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";
import { Footer } from "@/components/layout/Footer";
import { MobileNav, MobileDrawer, MobileDrawerProvider } from "@/components/layout/MobileNav";
import { QuickCaptureFAB } from "@/components/shared/QuickCaptureFAB";
import { AtelierBackdrop } from "@/components/shared/AtelierBackdrop";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <MobileDrawerProvider>
      <div className="relative min-h-screen bg-background">
        <AtelierBackdrop />
        <div className="relative z-10 min-h-screen">
          <Sidebar />
          <div className="flex flex-col lg:ml-64 min-h-screen">
            <Topbar />
            <main className="flex-1 p-4 md:p-8 pb-24 lg:pb-10">
              {children}
            </main>
            <Footer />
          </div>
          <MobileNav />
          <MobileDrawer />
          <QuickCaptureFAB />
        </div>
      </div>
    </MobileDrawerProvider>
  );
}
