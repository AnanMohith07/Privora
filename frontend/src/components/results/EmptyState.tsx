export default function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950 p-5 text-sm text-slate-400">
      {message}
    </div>
  );
}
