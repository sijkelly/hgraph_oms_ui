import { useProduct } from "@/api/hooks";
import type { PricedTerms } from "@/api/types";
import { deliveryText, optionText, priceName, quantityText } from "@/components/orders/describeTerms";
import MonthTable from "@/components/orders/MonthTable";
import Side from "./Side";

interface TermsProps {
  terms: PricedTerms;
  /** What the price is called, and the price */
  price: [string, string];
  extra: [string, string][];
}

/** The terms of an order, a draft or a price request, to read. */
export default function Terms({ terms, price, extra }: TermsProps) {
  const product = useProduct(terms.instrument);
  const lines: [string, string][] = [
    price,
    ["Portfolio", terms.portfolio],
    ["Book", terms.book],
    ...extra,
  ];
  return (
    <>
      <div>
        <p className="text-sm">{terms.counterparty}</p>
        <p className="text-xl font-bold">
          <Side side={terms.side} /> {quantityText(terms)}
        </p>
        <p className="font-medium">
          {terms.instrument}, {terms.delivery_period}
        </p>
        {product?.delivery_point && <p className="text-sm">{deliveryText(product)}</p>}
        {terms.option_type && <p className="text-lg font-bold">{optionText(terms)}</p>}
      </div>
      <dl className="space-y-1.5 border-y border-slate-200 py-3 text-sm">
        {lines.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4">
            <dt className="text-slate-500">{name}</dt>
            <dd className="text-right">{value || "—"}</dd>
          </div>
        ))}
      </dl>
      {terms.months.length > 0 && <MonthTable months={terms.months} unit={terms.unit} priceHeading={priceName(terms, product)} />}
    </>
  );
}
