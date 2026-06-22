import Header from "./Header";
import BottomNav from "./BottomNav";
import SiteFooter from "./SiteFooter";

const AppLayout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 pt-16 pb-20 md:pb-0">
        {children}
      </main>
      <SiteFooter />
      <BottomNav />
    </div>
  );
};

export default AppLayout;
