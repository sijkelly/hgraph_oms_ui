import { quantityText } from "@/components/orders/describeTerms";
import type { DeskRow } from "@/components/desk/deskRows";

const SOUND_KEY = "oms-alert-sound";

export function isSoundOn(): boolean {
  return localStorage.getItem(SOUND_KEY) !== "off";
}

export function setSoundOn(isOn: boolean) {
  localStorage.setItem(SOUND_KEY, isOn ? "on" : "off");
}

let audio: AudioContext | undefined;

/** Two short notes. Browsers allow no sound until the user has clicked or typed on the page. */
export function playSound() {
  if (!navigator.userActivation?.hasBeenActive) return;
  audio ??= new AudioContext();
  void audio.resume();
  for (const [i, frequency] of [660, 880].entries()) {
    const start = audio.currentTime + i * 0.16;
    const note = audio.createOscillator();
    const volume = audio.createGain();
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.2, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + 0.15);
  }
}

/** "default" until the user has been asked, and "denied" also where there are none. */
export function popUpPermission(): NotificationPermission {
  return "Notification" in window ? Notification.permission : "denied";
}

/** "Buy 10,000 MMBtu, Henry Hub Natural Gas, January 2028" */
export function describeRow({ terms }: DeskRow): string {
  return [`${terms.side} ${quantityText(terms)}`, terms.instrument, terms.delivery_period].filter(Boolean).join(", ");
}

/**
 * A pop-up from the computer itself, for when the desk is not in front. It leaves the customer out, as it can
 * show on a locked or shared screen.
 */
export function showPopUp(rows: DeskRow[], onOpen: (row: DeskRow) => void) {
  if (popUpPermission() !== "granted" || document.hasFocus()) return;
  const [first] = rows;
  const title = rows.length === 1 ? first.label : `${rows.length} new on the desk`;
  try {
    const popUp = new Notification(title, { body: rows.length === 1 ? describeRow(first) : "", tag: first.alertKey });
    popUp.onclick = () => {
      window.focus();
      popUp.close();
      if (rows.length === 1) onOpen(first);
    };
  } catch {
    // Phones have the permission but refuse pop-ups from a page; the alert is still on screen
  }
}
