import { useProducts } from "@/api/hooks";
import type { Product } from "@/api/types";
import { formatQuantity } from "@/lib/utils";
import Loaded from "./Loaded";
import SettingsTable from "./SettingsTable";

const KINDS: Record<Product["kind"], string> = { swap: "Swap", future: "Future", option: "Option", physical: "Physical" };

function kindText({ kind, delivery_point }: Product): string {
  return delivery_point ? `${KINDS[kind]}, at ${delivery_point}` : KINDS[kind];
}

export default function ProductsSection() {
  return (
    <Loaded query={useProducts()}>
      {(products) => (
        <SettingsTable
          columns={["Product", "Kind", "Also called", "Priced in", "Can be ordered in", "One lot is"]}
          rows={products.map((product) => [
            product.instrument,
            kindText(product),
            product.aliases.join(", ") || "—",
            `${product.currency} per ${product.price_unit}${product.index_priced ? `, against ${product.price_index}` : ""}`,
            product.units.join(", "),
            product.lot_size ? `${formatQuantity(String(product.lot_size))} ${product.lot_unit}` : "Not traded in lots",
          ])}
        />
      )}
    </Loaded>
  );
}
