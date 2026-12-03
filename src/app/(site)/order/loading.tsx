export default function Loading() {
  return (
    <div className="container-x py-10">
      <div className="animate-pulse space-y-4">
        <div className="h-32 rounded-2xl bg-cream-dark" />
        <div className="grid gap-3 lg:grid-cols-[1fr_360px]">
          <div className="h-[60vh] rounded-2xl bg-cream-dark" />
          <div className="hidden h-[60vh] rounded-2xl bg-cream-dark lg:block" />
        </div>
      </div>
    </div>
  );
}
