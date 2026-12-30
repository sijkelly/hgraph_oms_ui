import { useRef, useState } from "react";
import { describeError } from "@/api/client";
import { useSetMonthPrice } from "@/api/hooks";
import { monthAfter } from "@/components/desk/positionGrid";
import Notice from "@/components/shared/Notice";
import { inputClass, primaryButton, secondaryButton } from "@/components/shared/styles";
import { cn, formatMonth } from "@/lib/utils";

interface MonthPriceFormProps {
  products: string[];
  onClose: () => void;
}

/** Set prices one month after another: once one is saved, the form moves on to the next month. */
export default function MonthPriceForm({ products, onClose }: MonthPriceFormProps) {
  const setPrice = useSetMonthPrice();
  const [name, setName] = useState(products[0] ?? "");
  const [month, setMonth] = useState(() => monthAfter(new Date().toISOString().slice(0, 7), 1));
  const [text, setText] = useState("");
  const [said, setSaid] = useState("");
  const priceInput = useRef<HTMLInputElement>(null);
  const value = Number(text);
  const isMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
  const isValid = isMonth && text.trim() !== "" && Number.isFinite(value) && value > 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaid("");
    setPrice.mutate(
      { name, month, value },
      {
        onSuccess: () => {
          setSaid(`${name} for ${formatMonth(month)} is now ${value}.`);
          setMonth(monthAfter(month, 1));
          setText("");
          priceInput.current?.focus();
        },
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} aria-label="Set a month's price" className="space-y-3 rounded-lg border border-blue-600 bg-white p-4">
      <fieldset disabled={setPrice.isPending} className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          Product
          <select value={name} onChange={(e) => setName(e.target.value)} className={cn(inputClass, "w-64")}>
            {products.map((product) => (
              <option key={product}>{product}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Month (such as 2027-01)
          <input type="text" value={month} onChange={(e) => setMonth(e.target.value.trim())} className={inputClass} />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Price
          <input
            ref={priceInput}
            type="text"
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={!isValid} className={primaryButton}>
          {setPrice.isPending ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onClose} className={secondaryButton}>
          Close
        </button>
      </fieldset>
      {said && <Notice tone="success">{said}</Notice>}
      {setPrice.error && <Notice tone="error">Not changed: {describeError(setPrice.error)}</Notice>}
    </form>
  );
}
