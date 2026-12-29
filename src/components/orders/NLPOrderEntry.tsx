import { useState, type FormEvent } from "react";
import { describeError } from "@/api/client";
import { useParseNLP } from "@/api/hooks";
import { toParsedOrder, type ParsedOrder } from "./OrderFields";

interface NLPOrderEntryProps {
  onParsed: (parsed: ParsedOrder) => void;
}

export default function NLPOrderEntry({ onParsed }: NLPOrderEntryProps) {
  const [text, setText] = useState("");
  const parseNLP = useParseNLP();

  // Only when asked: each reading sends the text to the AI model and may cost money
  function handleParse(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || parseNLP.isPending) return;
    parseNLP.mutate(
      { text },
      { onSuccess: (result) => onParsed(toParsedOrder(result)) },
    );
  }

  return (
    <form onSubmit={handleParse} className="space-y-3">
      <p className="text-sm text-slate-500">
        Type your order in plain English, then press Enter. The fields are
        filled in for your review.
      </p>
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Buy 50,000 MMBtu of Henry Hub gas, January delivery, at $3.45 with ACME"
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={parseNLP.isPending || !text.trim()}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {parseNLP.isPending ? "Parsing..." : "Parse Order"}
        </button>
        {parseNLP.isError && (
          <span className="text-sm text-red-600">
            {describeError(parseNLP.error)}
          </span>
        )}
      </div>
    </form>
  );
}
