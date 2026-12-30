import type { ReactNode } from "react";

interface SettingsTableProps {
  columns: string[];
  /** One list of cells per line; the first cell names the line */
  rows: ReactNode[][];
}

export default function SettingsTable({ columns, rows }: SettingsTableProps) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
            {columns.map((name) => (
              <th key={name} scope="col" className="px-4 py-2.5 font-medium">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {rows.map((cells, line) => (
            <tr key={line} className="align-top">
              {cells.map((cell, column) => (
                <td key={column} className={column === 0 ? "min-w-32 px-4 py-3 font-semibold" : "px-4 py-3 text-slate-600"}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
