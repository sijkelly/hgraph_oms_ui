import { useState } from "react";
import { ClipboardList, MessageSquare, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { describeError } from "@/api/client";
import { useCreateOrder } from "@/api/hooks";
import { EMPTY_ORDER, type OrderFormData, type ParsedOrder } from "./OrderFields";
import AskForPrice from "@/components/prices/AskForPrice";
import CreditLeft from "@/components/credit/CreditLeft";
import { hasQuantity } from "./describeTerms";
import StructuredOrderForm from "./StructuredOrderForm";
import SubmittedNotice from "./SubmittedNotice";
import ChatPasteEntry from "./ChatPasteEntry";
import NLPOrderEntry from "./NLPOrderEntry";
import Card from "@/components/shared/Card";
import Notice from "@/components/shared/Notice";

type EntryMode = "structured" | "paste" | "nlp";

const MODES: { key: EntryMode; label: string; icon: typeof ClipboardList }[] = [
  { key: "structured", label: "Form", icon: ClipboardList },
  { key: "paste", label: "Paste Chat", icon: MessageSquare },
  { key: "nlp", label: "Natural Language", icon: Sparkles },
];

export default function OrderTicket() {
  const createOrder = useCreateOrder();
  const [mode, setMode] = useState<EntryMode>("structured");
  const [formData, setFormData] = useState<OrderFormData>(EMPTY_ORDER);
  const [parsed, setParsed] = useState<ParsedOrder | null>(null);

  function handleChange(data: OrderFormData) {
    setFormData(data);
    // The last result is about the previous order, not the one now being typed
    if (!createOrder.isPending) createOrder.reset();
  }

  function handleParsed(result: ParsedOrder) {
    handleChange(result.data);
    setParsed(result);
    setMode("structured");
  }

  function handleSubmit() {
    createOrder.mutate(formData, {
      // Only an accepted order clears the form; after a refusal the user can correct it
      onSuccess: () => {
        setFormData(EMPTY_ORDER);
        setParsed(null);
      },
    });
  }

  function handleReset() {
    handleChange(EMPTY_ORDER);
    setParsed(null);
  }

  const isComplete =
    formData.side &&
    formData.instrument &&
    hasQuantity(formData) &&
    formData.unit &&
    formData.counterparty;
  const canSubmit = isComplete && !createOrder.isPending;

  return (
    <Card>
      {/* Mode tabs */}
      <div className="flex border-b border-slate-200 -mx-4 -mt-4 mb-4 px-4">
        {MODES.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setMode(key)}
            className={cn(
              "flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors",
              mode === key
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-slate-500 hover:text-slate-700",
            )}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {/* Entry area based on mode */}
      <div className="mb-4">
        {mode === "structured" && (
          <div className="space-y-4">
            {parsed && (parsed.warnings.length > 0 || parsed.notes) && (
              <Notice tone="warning">
                <p className="font-medium">Check before submitting</p>
                <ul className="list-disc pl-5 mt-1">
                  {parsed.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                  {parsed.notes && <li>Note from the parser: {parsed.notes}</li>}
                </ul>
              </Notice>
            )}
            <StructuredOrderForm
              data={formData}
              onChange={handleChange}
              confidences={parsed?.confidences}
            />
            <div className="max-w-md">
              <CreditLeft terms={formData} />
            </div>
            <AskForPrice terms={formData} isComplete={!!isComplete} />
          </div>
        )}
        {mode === "paste" && <ChatPasteEntry onParsed={handleParsed} />}
        {mode === "nlp" && <NLPOrderEntry onParsed={handleParsed} />}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3 pt-4 border-t border-slate-200">
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="rounded-md bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {createOrder.isPending ? "Submitting..." : "Submit Order"}
        </button>
        <button
          onClick={handleReset}
          className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Clear
        </button>
        {!isComplete && (
          <span className="text-xs text-slate-500">
            Side, instrument, quantity, unit and counterparty are needed.
          </span>
        )}
      </div>

      {(createOrder.isError || createOrder.isSuccess) && (
        <div className="mt-4">
          {createOrder.isError ? (
            <Notice tone="error">Order not submitted: {describeError(createOrder.error)}</Notice>
          ) : (
            <SubmittedNotice order={createOrder.data} />
          )}
        </div>
      )}
    </Card>
  );
}
