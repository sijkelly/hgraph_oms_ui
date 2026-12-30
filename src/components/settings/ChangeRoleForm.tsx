import { useState } from "react";
import { describeError } from "@/api/client";
import { useRoles, useSetRole } from "@/api/hooks";
import type { Person } from "@/api/types";
import Notice from "@/components/shared/Notice";
import { inputClass, primaryButton, secondaryButton } from "@/components/shared/styles";
import { abilities } from "./roles";

const NO_ACCESS = "none";

interface ChangeRoleFormProps {
  /** Undefined to add someone */
  person: Person | undefined;
  people: Person[];
  onDone: (said: string) => void;
  onClose: () => void;
}

/** Give someone a role, or take theirs away. What the role allows is shown before it is saved. */
export default function ChangeRoleForm({ person, people, onDone, onClose }: ChangeRoleFormProps) {
  const { data: roles = {}, error: rolesError } = useRoles();
  const setRole = useSetRole();
  const [typedId, setTypedId] = useState("");
  const [choice, setChoice] = useState("");
  const userId = person?.user_id ?? typedId.trim();
  const existing = person ? undefined : people.find((p) => p.user_id === userId);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const role = choice === NO_ACCESS ? "" : choice;
    setRole.mutate(
      { userId, role },
      { onSuccess: () => onDone(role ? `${userId} now has the role ${role}.` : `${userId} no longer has access.`) },
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={person ? `Change ${person.user_id}` : "Add a person"}
      className="space-y-3 rounded-lg border border-blue-600 bg-white p-4"
    >
      {person && (
        <p className="text-sm">
          <span className="font-semibold">{person.user_id}</span> has the role {person.role} now.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        {!person && (
          <label className="text-xs font-medium text-slate-600">
            User ID they sign in with
            <input
              type="text"
              autoFocus
              value={typedId}
              onChange={(e) => setTypedId(e.target.value)}
              className={`${inputClass} w-64`}
            />
          </label>
        )}
        <label className="text-xs font-medium text-slate-600">
          New role
          <select value={choice} onChange={(e) => setChoice(e.target.value)} className={`${inputClass} w-64 bg-white`}>
            <option value="">Select...</option>
            {Object.keys(roles)
              .filter((role) => role !== person?.role)
              .map((role) => (
                <option key={role}>{role}</option>
              ))}
            {person && <option value={NO_ACCESS}>No access at all</option>}
          </select>
        </label>
        <button
          type="submit"
          disabled={!userId || !choice || !!existing || setRole.isPending}
          className={primaryButton}
        >
          {setRole.isPending ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onClose} className={secondaryButton}>
          {person ? "Leave as it is" : "Do not add"}
        </button>
      </div>
      {choice && (
        <p className="text-sm text-slate-600">
          {choice === NO_ACCESS ? "They will not be able to see or do anything." : `Can do: ${abilities(roles[choice])}`}
        </p>
      )}
      {choice in roles && roles[choice].includes("draft_only") && (
        <Notice tone="warning">This role is for AI agents. It cannot be changed on this screen afterwards.</Notice>
      )}
      {existing && (
        <Notice tone="warning">
          {userId} already has the role {existing.role}. Use Change beside their name.
        </Notice>
      )}
      {rolesError && <Notice tone="error">The roles could not be read: {rolesError.message}</Notice>}
      {setRole.error && <Notice tone="error">Not changed: {describeError(setRole.error)}</Notice>}
    </form>
  );
}
