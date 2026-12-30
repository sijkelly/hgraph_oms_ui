import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { DeskRow } from "@/components/desk/deskRows";
import { describeRow, isSoundOn, playSound, popUpPermission, setSoundOn, showPopUp } from "./announce";
import { useAlerts } from "./useAlerts";

const SHOWN = 3;

/**
 * Tells the user of something new for them on the desk, on whichever page they are. In the sidebar, so that an
 * alert never comes up over, or moves, a button that someone is about to press.
 */
export default function Alerts() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [hasSound, setHasSound] = useState(isSoundOn);
  const [permission, setPermission] = useState(popUpPermission);

  const { alerts, dismiss } = useAlerts();
  const announced = useRef(new Set<string>());

  function open(row: DeskRow) {
    dismiss(row);
    // Keeping the address keeps an order form that is open, and what is typed in it
    navigate({ pathname: "/", search: pathname === "/" ? search : "" }, { state: { open: row.id } });
  }

  // Once for each alert, however often the page is drawn again
  useEffect(() => {
    const fresh = alerts.filter((row) => !announced.current.has(row.alertKey));
    if (fresh.length === 0) return;
    for (const row of fresh) announced.current.add(row.alertKey);
    if (hasSound) playSound();
    showPopUp(fresh, open);
  });

  function handleSound(isOn: boolean) {
    setSoundOn(isOn);
    setHasSound(isOn);
    if (isOn) playSound(); // so that they know it
  }

  return (
    <div className="space-y-2 px-3 py-3">
      <div role="log" aria-label="Alerts" className="space-y-2">
        {alerts.slice(0, SHOWN).map((row) => (
          <div key={row.alertKey} className="flex items-start rounded-md border border-amber-400 bg-amber-50 text-xs">
            <button onClick={() => open(row)} className="min-w-0 flex-1 p-2 text-left">
              <span className="block text-sm font-semibold text-amber-800">{row.label}</span>
              <span className="block font-semibold text-slate-900">{row.terms.counterparty}</span>
              <span className="block text-slate-600">{describeRow(row)}</span>
            </button>
            <button onClick={() => dismiss(row)} aria-label={`Dismiss ${row.label} ${row.id}`} className="p-2 text-slate-500">
              <X size={14} />
            </button>
          </div>
        ))}
        {alerts.length > SHOWN && <p className="px-2 text-xs text-slate-600">and {alerts.length - SHOWN} more on the desk</p>}
      </div>
      <label className="flex items-center gap-2 px-2 text-xs text-slate-500">
        <input type="checkbox" checked={hasSound} onChange={(e) => handleSound(e.target.checked)} />
        Alert sound
      </label>
      {permission === "default" && (
        <button
          onClick={() => void Notification.requestPermission().then(setPermission)}
          className="px-2 text-left text-xs text-blue-600 hover:text-blue-800"
        >
          Also alert me outside this window
        </button>
      )}
    </div>
  );
}
