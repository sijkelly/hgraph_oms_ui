import { useState } from "react";
import { describeError } from "@/api/client";
import { useSetRate } from "@/api/hooks";
import type { PlatformSettings, RateInUse, RateKind } from "@/api/types";
import Notice from "@/components/shared/Notice";
import { inputClass, primaryButton, secondaryButton } from "@/components/shared/styles";

const BIG_MOVE = 0.2;

interface ChangeRateFormProps {
  kind: RateKind;
  rate: RateInUse;
  onDone: (settings: PlatformSettings) => void;
  onClose: () => void;
}

/** Set a reference price or exchange rate. A big move is pointed out first, since it may be a slip. */
export default function ChangeRateForm({ kind, rate, onDone, onClose }: ChangeRateFormProps) {
  const setRate = useSetRate();
  const [text, setText] = useState("");
  const value = Number(text);
  const isValid = text.trim() !== "" && Number.isFinite(value) && value > 0;
  const move = isValid && rate.value ? value / rate.value - 1 : 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRate.mutate({ kind, name: rate.name, value }, { onSuccess: onDone });
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={`Change ${rate.name}`}
      className="space-y-3 rounded-lg border border-blue-600 bg-white p-4"
    >
      <p className="text-sm">
        <span className="font-semibold">{rate.name}</span> is{" "}
        {rate.value === null ? "not set" : `${rate.value} ${rate.unit}`.trim()} now. The new value is used from the next
        order on.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          New value {rate.unit && `(${rate.unit})`}
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={!isValid || setRate.isPending} className={primaryButton}>
          {setRate.isPending ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onClose} className={secondaryButton}>
          Leave as it is
        </button>
      </div>
      {Math.abs(move) > BIG_MOVE && (
        <Notice tone="warning">
          That is {Math.round(Math.abs(move) * 100).toLocaleString("en-US")}% {move > 0 ? "higher" : "lower"} than now.
          Please check it.
        </Notice>
      )}
      {setRate.error && <Notice tone="error">Not changed: {describeError(setRate.error)}</Notice>}
    </form>
  );
}
