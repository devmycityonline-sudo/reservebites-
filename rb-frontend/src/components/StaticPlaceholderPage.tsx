export default function StaticPlaceholderPage({ title }: { title: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center px-4">
      <h1 className="text-3xl font-bold text-orange-500 mb-3">{title}</h1>
      <p className="text-muted-foreground">This page is coming soon.</p>
    </div>
  );
}
