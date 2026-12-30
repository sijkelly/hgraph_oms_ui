import { useState } from "react";
import { usePeople } from "@/api/hooks";
import type { Person } from "@/api/types";
import { useAuth } from "@/auth/AuthContext";
import Notice from "@/components/shared/Notice";
import { secondaryButton } from "@/components/shared/styles";
import ChangeRoleForm from "./ChangeRoleForm";
import Loaded from "./Loaded";
import SettingsTable from "./SettingsTable";
import { abilities } from "./roles";

export default function PeopleSection() {
  const { userId } = useAuth();
  const people = usePeople();
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  const [said, setSaid] = useState("");

  function edit(target: Person | "new") {
    setSaid("");
    setEditing(target);
  }

  /** The API refuses the same two. */
  function change(person: Person) {
    if (person.user_id === userId) return "You: ask another administrator";
    if (person.allowed_actions.includes("draft_only")) return "Fixed";
    return (
      <button onClick={() => edit(person)} aria-label={`Change ${person.user_id}`} className={secondaryButton}>
        Change
      </button>
    );
  }

  return (
    <Loaded query={people}>
      {(data) => (
        <>
          {said && <Notice tone="success">{said}</Notice>}
          {editing ? (
            <ChangeRoleForm
              key={editing === "new" ? "" : editing.user_id}
              person={editing === "new" ? undefined : editing}
              people={data}
              onDone={(text) => {
                setSaid(text);
                setEditing(null);
              }}
              onClose={() => setEditing(null)}
            />
          ) : (
            <button onClick={() => edit("new")} className={secondaryButton}>
              Add a person
            </button>
          )}
          <SettingsTable
            columns={["Person", "Role", "Can do", ""]}
            rows={data.map((person) => [
              person.user_id,
              person.role,
              abilities(person.allowed_actions),
              change(person),
            ])}
          />
        </>
      )}
    </Loaded>
  );
}
