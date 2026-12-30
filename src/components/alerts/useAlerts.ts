import { useState } from "react";
import { useCreditOptions, useOrders, usePriceRequests, useProposals } from "@/api/hooks";
import { useAuth } from "@/auth/AuthContext";
import { type DeskRow, deskRows } from "@/components/desk/deskRows";

/**
 * What has come up on the desk for this user since they signed in, until it is dealt with or dismissed.
 * What was already waiting is not news: the desk and its count show it.
 */
export function useAlerts(): { alerts: DeskRow[]; dismiss: (row: DeskRow) => void } {
  const { userId, entitlements } = useAuth();
  const { data: orders } = useOrders();
  const { data: proposals } = useProposals();
  const { data: priceRequests } = usePriceRequests();
  const { data: creditOptions } = useCreditOptions();
  const [known, setKnown] = useState<ReadonlySet<string> | null>(null);

  const isLoaded = orders && proposals && priceRequests && creditOptions && entitlements;
  const rows = isLoaded
    ? deskRows({ orders, proposals, priceRequests, trades: [], unconfirmed: [], creditOptions, userId, entitlements })
    : [];
  const news = rows.filter((row) => row.alertKey);
  if (isLoaded && !known) setKnown(new Set(news.map((row) => row.alertKey)));
  const alerts = known ? news.filter((row) => !known.has(row.alertKey)) : [];

  return { alerts, dismiss: (row) => setKnown(new Set(known).add(row.alertKey)) };
}
