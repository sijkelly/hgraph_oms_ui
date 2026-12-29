import { useState } from "react";
import { describeError } from "@/api/client";
import { useParseNLP } from "@/api/hooks";
import { toParsedOrder, type ParsedOrder } from "./OrderFields";

interface ChatPasteEntryProps {
  onParsed: (parsed: ParsedOrder) => void;
}

export default function ChatPasteEntry({ onParsed }: ChatPasteEntryProps) {
  const [text, setText] = useState("");
  const parseNLP = useParseNLP();

  function handleParse() {
    if (!text.trim()) return;
    parseNLP.mutate(
      { text },
      {
        onSuccess: (result) => onParsed(toParsedOrder(result)),
      },
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        Paste a client chat message, email, or Bloomberg message below. The
        order fields are filled in for your review.
      </p>
      <textarea
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`e.g.\n"Hey, can you buy 50k MMBtu of HH gas for Jan delivery at $3.45? This is for ACME account."`}
        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <div className="flex items-center gap-3">
        <button
          onClick={handleParse}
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
    </div>
  );
}
