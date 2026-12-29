import { useState } from "react";
import { describeError } from "@/api/client";
import { useCreditDecision, type CreditDecision } from "@/api/hooks";
import Notice from "@/components/shared/Notice";
import { dangerButton, inputClass, primaryButton } from "@/components/shared/styles";

interface CreditDecisionFormProps {
  orderId: string;
  label: string;
  choices: { text: string; decision: CreditDecision; isRefusal?: boolean }[];
}

/** A reason, which every credit decision needs, and a button for each decision open to the user. */
export default function CreditDecisionForm({ orderId, label, choices }: CreditDecisionFormProps) {
  const decide = useCreditDecision(orderId);
  const [reason, setReason] = useState("");

  function handleDecide(decision: CreditDecision) {
    decide.mutate({ ...decision, reason: reason.trim() }, { onSuccess: () => setReason("") });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-600">
          {label}
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className={`${inputClass} w-80`}
          />
        </label>
        {choices.map(({ text, decision, isRefusal }) => (
          <button
            key={text}
            onClick={() => handleDecide(decision)}
            disabled={decide.isPending || !reason.trim()}
            className={isRefusal ? dangerButton : primaryButton}
          >
            {text}
          </button>
        ))}
      </div>
      {decide.isError && (
        <Notice tone="error">Not recorded: {describeError(decide.error)}</Notice>
      )}
    </div>
  );
}
