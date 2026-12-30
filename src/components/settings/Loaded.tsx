import type { ReactNode } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import Notice from "@/components/shared/Notice";

interface LoadedProps<T> {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}

/** What was asked for, once it is here. A failed refresh is said, so that old figures never pass for new ones. */
export default function Loaded<T>({ query, children }: LoadedProps<T>) {
  return (
    <div className="space-y-4">
      {query.error && <Notice tone="error">This could not be read just now: {query.error.message}</Notice>}
      {query.data !== undefined && children(query.data)}
      {query.isPending && <p className="text-sm text-slate-500">Loading…</p>}
    </div>
  );
}
