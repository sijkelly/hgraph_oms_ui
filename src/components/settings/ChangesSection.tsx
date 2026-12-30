import { useSettingChanges } from "@/api/hooks";
import Loaded from "./Loaded";
import SettingsTable from "./SettingsTable";

export default function ChangesSection() {
  return (
    <Loaded query={useSettingChanges()}>
      {(changes) =>
        changes.length > 0 ? (
          <SettingsTable
            columns={["What", "From", "To", "Changed by", "When"]}
            rows={changes.map((change) => [
              `${change.name} (${change.setting})`,
              change.old_value || "Nothing",
              change.new_value || "Nothing",
              change.changed_by,
              new Date(change.changed_at).toLocaleString(),
            ])}
          />
        ) : (
          <p className="text-sm text-slate-600">Nothing has been changed on this screen yet.</p>
        )
      }
    </Loaded>
  );
}
