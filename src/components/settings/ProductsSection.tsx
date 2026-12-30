import { useProducts } from "@/api/hooks";
import { formatQuantity } from "@/lib/utils";
import Loaded from "./Loaded";
import SettingsTable from "./SettingsTable";

export default function ProductsSection() {
  return (
    <Loaded query={useProducts()}>
      {(products) => (
        <SettingsTable
          columns={["Product", "Kind", "Also called", "Priced in", "Can be ordered in", "One lot is"]}
          rows={products.map((product) => [
            product.instrument,
            { swap: "Swap", future: "Future", option: "Option", physical: "Physical" }[product.kind],
            product.aliases.join(", ") || "—",
            `${product.currency} per ${product.price_unit}`,
            product.units.join(", "),
            product.lot_size ? `${formatQuantity(String(product.lot_size))} ${product.lot_unit}` : "Not traded in lots",
          ])}
        />
      )}
    </Loaded>
  );
}
