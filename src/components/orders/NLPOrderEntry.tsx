import { useCallback, useEffect, useRef, useState } from "react";
import { useParseNLP } from "@/api/hooks";
import { toParsedOrder, type OrderFormData, type ParsedOrder } from "./OrderFields";

interface NLPOrderEntryProps {
  onParsed: (parsed: ParsedOrder) => void;
}

export default function NLPOrderEntry({ onParsed }: NLPOrderEntryProps) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<OrderFormData | null>(null);
  const parseNLP = useParseNLP();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const doParse = useCallback(
    (value: string) => {
      if (!value.trim() || value.trim().length < 10) {
        setPreview(null);
        return;
      }
      parseNLP.mutate(
        { text: value },
        {
          onSuccess: (result) => {
            const parsed = toParsedOrder(result);
            setPreview(parsed.data);
            onParsed(parsed);
          },
        },
      );
    },
    [parseNLP, onParsed],
  );

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doParse(text), 800);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        Type your order in plain English. Fields will be extracted automatically
        as you type.
      </p>
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Buy 50,000 MMBtu of Henry Hub gas, January delivery, at $3.45 with ACME"
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />

      {parseNLP.isPending && (
        <p className="text-xs text-slate-400">Parsing...</p>
      )}

      {preview && Object.keys(preview).length > 0 && (
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-medium text-slate-500 mb-2">Extracted fields:</p>
          <div className="flex flex-wrap gap-2">
            {Object.entries(preview).map(([key, value]) =>
              value ? (
                <span
                  key={key}
                  className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800"
                >
                  {key}: {value}
                </span>
              ) : null,
            )}
          </div>
        </div>
      )}

      {parseNLP.isError && (
        <p className="text-sm text-red-600">
          {parseNLP.error.message}
        </p>
      )}
    </div>
  );
}
