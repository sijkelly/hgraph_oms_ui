import { useId, useState } from "react";
import { useEntities, usePortfolios, useProducts } from "@/api/hooks";
import type { Product, StripMonth } from "@/api/types";
import { deliveryText, hasMonthPrices, KIND_NAMES, portfolioText, type NeededField } from "./describeTerms";
import MonthsEditor from "./MonthsEditor";
import type { OrderFormData } from "./OrderFields";
import { SIDE_OPTIONS, ORDER_TYPE_OPTIONS, findProduct, unitOptions } from "./OrderFields";
import { wholeMonths } from "./tenor";
import TenorPicker from "./TenorPicker";
import Notice from "@/components/shared/Notice";

interface StructuredOrderFormProps {
  data: OrderFormData;
  onChange: (data: OrderFormData) => void;
  confidences?: Record<string, number>;
  /** Fields to point out, because they are needed and empty */
  missing?: NeededField[];
}

/** Include a parsed value that is not a usual option, so the form never hides what would be sent. */
function withCurrent(options: string[], current: string): string[] {
  return !current || options.includes(current) ? options : [...options, current];
}

/** Whether a volume is zero, not just empty */
const isZero = (quantity: string) => quantity.trim() !== "" && Number(quantity) === 0;

function confidenceClass(confidence?: number): string {
  if (confidence === undefined) return "";
  if (confidence >= 0.8) return "ring-2 ring-green-300";
  if (confidence >= 0.5) return "ring-2 ring-amber-300";
  return "ring-2 ring-red-300";
}

function ConfidenceDot({ confidence }: { confidence?: number }) {
  if (confidence === undefined) return null;
  const color =
    confidence >= 0.8
      ? "bg-green-500"
      : confidence >= 0.5
        ? "bg-amber-500"
        : "bg-red-500";
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full ${color} ml-1`}
      title={`Confidence: ${(confidence * 100).toFixed(0)}%`}
    />
  );
}

export default function StructuredOrderForm({
  data,
  onChange,
  confidences,
  missing = [],
}: StructuredOrderFormProps) {
  // Two of these can be on screen: a new order, and a draft being changed
  const id = useId();
  // Suggestions only: the counterparty must be the exact symbol, and the API checks it
  const { data: entities = [] } = useEntities();
  const { data: products = [], error: productsError } = useProducts();
  const { data: portfolios = [] } = usePortfolios();
  const product = findProduct(products, data.instrument);
  // The kind of deal follows from the product; until there is one it is what was chosen
  const [chosenKind, setChosenKind] = useState<Product["kind"] | "">("");
  const kind = product?.kind ?? (data.option_type || data.strike ? "option" : chosenKind);
  const kinds = (Object.keys(KIND_NAMES) as Product["kind"][]).filter((each) => products.some((p) => p.kind === each));
  const ofKind = products.filter((p) => !kind || p.kind === kind);

  function set(field: Exclude<keyof OrderFormData, "months">, value: string) {
    onChange({ ...data, [field]: value });
  }

  function setInstrument(instrument: string) {
    const named = findProduct(products, instrument);
    if (named) setChosenKind(named.kind);
    onChange({ ...data, instrument, ...fitting(named, named?.kind) });
  }

  /** What the order keeps with another product. Terms that it cannot have would be sent without being on screen. */
  function fitting(named: Product | undefined, newKind: Product["kind"] | undefined): Partial<OrderFormData> {
    const unit = named && !named.units.includes(data.unit) ? "" : data.unit;
    const isListed = !!named?.contract_code; // one contract month
    // An outright price must never be left to stand as a differential or a premium, nor the other way round
    const isPricedAlike =
      !product || !named || ((product.kind === "option") === (named.kind === "option") && product.priced_against === named.priced_against);
    return {
      ...(!isPricedAlike && { price: "", ...(!isListed && { months: data.months.map((month) => ({ ...month, price: "" })) }) }),
      unit: named?.units.length === 1 ? named.units[0] : unit,
      ...(newKind && newKind !== "option" && { option_type: "", strike: "" }),
      ...(isListed && { months: [] }),
      ...(isListed && data.months.length > 0 && { quantity: "" }),
      ...(isListed && period.length !== 1 && { delivery_period: "" }),
    };
  }

  function setKind(newKind: Product["kind"] | "") {
    setChosenKind(newKind);
    // Keep to the same index if the desk has this kind of deal on it, and choose where there is no choice
    const all = products.filter((p) => p.kind === newKind);
    const same = all.filter((p) => p.price_index === product?.price_index);
    const named = [same, all].find((found) => found.length === 1)?.[0];
    onChange({ ...data, instrument: named?.instrument ?? "", ...fitting(named, newKind || undefined) });
  }

  function setTenor(delivery_period: string, newGaps: string[]) {
    const newPeriod = wholeMonths(delivery_period);
    const volumes = new Set(data.months.map((month) => month.quantity).filter((quantity) => !isZero(quantity)));
    const common = data.quantity || (volumes.size === 1 ? [...volumes][0] : "");
    let months = data.months;
    let quantity = data.quantity;
    if (!delivery_period) {
      // Only half chosen, so what was entered for each month is kept
    } else if (newGaps.length > 0) {
      // Months left out are still in the period, with nothing delivered
      months = newPeriod.map((month) => {
        if (newGaps.includes(month)) return { month, quantity: "0", price: "" };
        const entered = data.months.find((m) => m.month === month);
        return entered && !isZero(entered.quantity) ? entered : { month, quantity: common, price: "" };
      });
      quantity = "";
    } else if (gaps.length > 0 && volumes.size <= 1 && !pricedByMonth) {
      months = []; // it varied only because of the months left out
      quantity = common;
    } else if (months.length > 0) {
      months = newPeriod.length > 1 ? toMonths(newPeriod) : [];
    }
    onChange({ ...data, delivery_period, months, quantity });
  }

  function toMonths(period: string[]): StripMonth[] {
    return period.map(
      (month) => data.months.find((m) => m.month === month) ?? { month, quantity: data.quantity, price: "" },
    );
  }

  function setVaries(varies: boolean) {
    onChange({ ...data, quantity: "", months: varies ? toMonths(period) : [] });
  }

  function setMonths(months: StripMonth[]) {
    // The order has one price or a price for each month, never both
    onChange({ ...data, months, price: hasMonthPrices({ months }) ? "" : data.price });
  }

  function setOrderType(orderType: string) {
    // The API refuses a market order that carries a price
    const isMarket = orderType === "Market";
    const months = isMarket ? data.months.map((month) => ({ ...month, price: "" })) : data.months;
    onChange({ ...data, order_type: orderType, price: isMarket ? "" : data.price, months });
  }

  const isMarket = data.order_type === "Market";
  // Read from a message, the terms may name an option before the product is known
  const isOption = kind === "option";
  const varies = data.months.length > 0;
  const period = wholeMonths(data.delivery_period);
  const gaps = data.months.filter((month) => isZero(month.quantity)).map((month) => month.month);
  const canVary = varies || (period.length > 1 && !product?.contract_code);
  const pricedByMonth = hasMonthPrices(data);

  const inputCls =
    "w-full rounded-md border border-slate-300 px-3 py-2 text-sm placeholder:italic placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50";
  const fieldClass = (field: NeededField) =>
    missing.includes(field) ? "ring-2 ring-red-500" : confidenceClass(confidences?.[field]);

  return (
    <div className="@container">
      <div className="grid grid-cols-1 @2xs:grid-cols-2 @3xl:grid-cols-3 gap-4">
        {productsError && (
          <div className="@2xs:col-span-2 @3xl:col-span-3">
            <Notice tone="error">The list of products could not be loaded: {productsError.message}</Notice>
          </div>
        )}

        {/* Side */}
        <div>
          <label htmlFor={`${id}-side`} className="block text-xs font-medium text-slate-600 mb-1">
            Side <ConfidenceDot confidence={confidences?.side} />
          </label>
          <select
            id={`${id}-side`}
            value={data.side}
            onChange={(e) => set("side", e.target.value)}
            className={`${inputCls} ${fieldClass("side")}`}
          >
            <option value="">Select...</option>
            {withCurrent(SIDE_OPTIONS, data.side).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {/* Instrument: the kind of deal */}
        <div>
          <label htmlFor={`${id}-kind`} className="block text-xs font-medium text-slate-600 mb-1">
            Instrument <ConfidenceDot confidence={confidences?.instrument} />
          </label>
          <select
            id={`${id}-kind`}
            value={kind}
            onChange={(e) => setKind(e.target.value as Product["kind"] | "")}
            className={`${inputCls} ${fieldClass("instrument")}`}
          >
            <option value="">Select...</option>
            {kinds.map((each) => <option key={each} value={each}>{KIND_NAMES[each]}</option>)}
          </select>
        </div>

        {/* Product */}
        <div>
          <label htmlFor={`${id}-instrument`} className="block text-xs font-medium text-slate-600 mb-1">
            Product <ConfidenceDot confidence={confidences?.instrument} />
          </label>
          <select
            id={`${id}-instrument`}
            value={product?.instrument ?? data.instrument}
            onChange={(e) => setInstrument(e.target.value)}
            className={`${inputCls} ${fieldClass("instrument")}`}
          >
            <option value="">Select...</option>
            {withCurrent(ofKind.map((p) => p.instrument), product?.instrument ?? data.instrument).map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          {product?.delivery_point && <p className="mt-1 text-xs text-slate-600">{deliveryText(product)}</p>}
          {product?.index_priced && (
            <p className="mt-1 text-xs text-slate-600">
              Priced as a differential to {product.priced_against || product.price_index}: above it, below it (-0.05) or 0.
            </p>
          )}
        </div>

        {isOption && (
          <>
            <div>
              <label htmlFor={`${id}-option_type`} className="block text-xs font-medium text-slate-600 mb-1">
                Call or put <ConfidenceDot confidence={confidences?.option_type} />
              </label>
              <select
                id={`${id}-option_type`}
                value={data.option_type}
                onChange={(e) => set("option_type", e.target.value)}
                className={`${inputCls} ${fieldClass("option_type")}`}
              >
                <option value="">Select...</option>
                <option value="Call">Call</option>
                <option value="Put">Put</option>
              </select>
            </div>
            <div className="@3xl:col-span-2">
              <label htmlFor={`${id}-strike`} className="block text-xs font-medium text-slate-600 mb-1">
                Strike <ConfidenceDot confidence={confidences?.strike} />
              </label>
              <input
                type="text"
                placeholder="e.g. 4.50"
                id={`${id}-strike`}
                value={data.strike}
                onChange={(e) => set("strike", e.target.value)}
                className={`${inputCls} ${fieldClass("strike")}`}
              />
            </div>
          </>
        )}

        {/* Tenor */}
        <div className="@2xs:col-span-2 @3xl:col-span-3">
          <label htmlFor={`${id}-delivery_period`} className="block text-xs font-medium text-slate-600 mb-1">
            Tenor <ConfidenceDot confidence={confidences?.delivery_period} />
          </label>
          <TenorPicker
            id={`${id}-delivery_period`}
            value={data.delivery_period}
            gaps={gaps}
            onlyMonth={!!product?.contract_code}
            onChange={setTenor}
            className={`${inputCls} ${fieldClass("delivery_period")}`}
          />
          {canVary && (
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={varies} onChange={(e) => setVaries(e.target.checked)} />
              Volume varies by month
            </label>
          )}
        </div>

        {/* Quantity */}
        <div>
          <label htmlFor={`${id}-quantity`} className="block text-xs font-medium text-slate-600 mb-1">
            Quantity <ConfidenceDot confidence={confidences?.quantity} />
          </label>
          <input
            type="text"
            placeholder={varies ? "By month, below" : "e.g. 50000"}
            disabled={varies}
            id={`${id}-quantity`}
            value={data.quantity}
            onChange={(e) => set("quantity", e.target.value)}
            className={`${inputCls} ${fieldClass("quantity")}`}
          />
        </div>

        {/* Unit */}
        <div>
          <label htmlFor={`${id}-unit`} className="block text-xs font-medium text-slate-600 mb-1">
            Unit <ConfidenceDot confidence={confidences?.unit} />
          </label>
          <select
            id={`${id}-unit`}
            value={data.unit}
            onChange={(e) => set("unit", e.target.value)}
            className={`${inputCls} ${fieldClass("unit")}`}
          >
            <option value="">Select...</option>
            {withCurrent(unitOptions(products, data.instrument), data.unit).map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          {data.unit === "lots" && product && product.lot_size > 0 && (
            <p className="mt-1 text-xs text-slate-500">
              1 lot is {product.lot_size.toLocaleString()} {product.lot_unit}
            </p>
          )}
        </div>

        {/* Price */}
        <div>
          <label htmlFor={`${id}-price`} className="block text-xs font-medium text-slate-600 mb-1">
            {isOption ? "Premium" : product?.index_priced ? `Differential to ${product.kind === "basis_swap" ? "other " : ""}index` : "Price"} <ConfidenceDot confidence={confidences?.price} />
          </label>
          <input
            type="text"
            placeholder={isMarket ? "None: market order" : pricedByMonth ? "By month, below" : product?.index_priced ? "e.g. -0.05" : "e.g. 3.45"}
            disabled={(isMarket || pricedByMonth) && !data.price}
            id={`${id}-price`}
            value={data.price}
            onChange={(e) => set("price", e.target.value)}
            className={`${inputCls} ${fieldClass("price")}`}
          />
        </div>

        {/* Order Type */}
        <div>
          <label htmlFor={`${id}-order_type`} className="block text-xs font-medium text-slate-600 mb-1">
            Order Type <ConfidenceDot confidence={confidences?.order_type} />
          </label>
          <select
            id={`${id}-order_type`}
            value={data.order_type}
            onChange={(e) => setOrderType(e.target.value)}
            className={`${inputCls} ${confidenceClass(confidences?.order_type)}`}
          >
            {withCurrent(ORDER_TYPE_OPTIONS, data.order_type).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        {/* Counterparty */}
        <div>
          <label htmlFor={`${id}-counterparty`} className="block text-xs font-medium text-slate-600 mb-1">
            Counterparty <ConfidenceDot confidence={confidences?.counterparty} />
          </label>
          <input
            type="text"
            placeholder="Choose or type a symbol"
            list={`${id}-counterparties`}
            id={`${id}-counterparty`}
            value={data.counterparty}
            onChange={(e) => set("counterparty", e.target.value)}
            className={`${inputCls} ${fieldClass("counterparty")}`}
          />
          <datalist id={`${id}-counterparties`}>
            {entities.map((entity) => (
              <option key={entity.symbol} value={entity.symbol}>{entity.name}</option>
            ))}
          </datalist>
        </div>

        {/* Portfolio */}
        <div>
          <label htmlFor={`${id}-portfolio`} className="block text-xs font-medium text-slate-600 mb-1">
            Portfolio <ConfidenceDot confidence={confidences?.portfolio} />
          </label>
          <input
            type="text"
            placeholder="Choose or type a portfolio"
            list={`${id}-portfolios`}
            id={`${id}-portfolio`}
            value={portfolioText(data)}
            // A book is the same thing, so an order that came with one of its own gives it up
            onChange={(e) => onChange({ ...data, portfolio: e.target.value, book: "" })}
            className={`${inputCls} ${confidenceClass(confidences?.portfolio)}`}
          />
          <datalist id={`${id}-portfolios`}>
            {portfolios.map((portfolio) => (
              <option key={portfolio.symbol} value={portfolio.symbol}>{portfolio.name}</option>
            ))}
          </datalist>
        </div>

        {varies && (
          <div className="@2xs:col-span-2 @3xl:col-span-3">
            <MonthsEditor months={data.months} unit={data.unit} hasPrices={!isMarket} onChange={setMonths} />
          </div>
        )}
      </div>
    </div>
  );
}
