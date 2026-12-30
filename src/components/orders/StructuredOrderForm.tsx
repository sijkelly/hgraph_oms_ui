import { useId } from "react";
import { useEntities, useProducts } from "@/api/hooks";
import type { StripMonth } from "@/api/types";
import { deliveryMonths } from "./deliveryMonths";
import { deliveryText, hasMonthPrices } from "./describeTerms";
import MonthsEditor from "./MonthsEditor";
import type { OrderFormData } from "./OrderFields";
import { SIDE_OPTIONS, ORDER_TYPE_OPTIONS, findProduct, unitOptions } from "./OrderFields";
import Notice from "@/components/shared/Notice";

interface StructuredOrderFormProps {
  data: OrderFormData;
  onChange: (data: OrderFormData) => void;
  confidences?: Record<string, number>;
}

/** Include a parsed value that is not a usual option, so the form never hides what would be sent. */
function withCurrent(options: string[], current: string): string[] {
  return !current || options.includes(current) ? options : [...options, current];
}

function fieldClass(confidence?: number): string {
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
}: StructuredOrderFormProps) {
  // Two of these can be on screen: a new order, and a draft being changed
  const id = useId();
  // Suggestions only: the counterparty must be the exact symbol, and the API checks it
  const { data: entities = [] } = useEntities();
  const { data: products = [], error: productsError } = useProducts();
  const product = findProduct(products, data.instrument);

  function set(field: Exclude<keyof OrderFormData, "months">, value: string) {
    onChange({ ...data, [field]: value });
  }

  function setInstrument(instrument: string) {
    // A unit the newly named product cannot be in has to be chosen again
    const named = findProduct(products, instrument);
    const unit = named && !named.units.includes(data.unit) ? "" : data.unit;
    // Terms that the named product cannot have would otherwise be sent without being on screen
    const option = named && named.kind !== "option" ? { option_type: "", strike: "" } : {};
    onChange({ ...data, instrument, unit, ...option, months: named?.contract_code ? [] : data.months });
  }

  function setPeriod(delivery_period: string) {
    const period = deliveryMonths(delivery_period);
    let months = data.months;
    // While it is still being typed, what was entered for each month is kept
    if (months.length > 0 && period.length > 0) months = period.length > 1 ? toMonths(period) : [];
    onChange({ ...data, delivery_period, months });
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
  const isOption = product ? product.kind === "option" : !!(data.option_type || data.strike);
  const varies = data.months.length > 0;
  const period = deliveryMonths(data.delivery_period);
  const canVary = varies || (period.length > 1 && !product?.contract_code);
  const pricedByMonth = hasMonthPrices(data);

  const inputCls =
    "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50";

  return (
    <div className="@container">
      <div className="grid grid-cols-1 @2xs:grid-cols-2 @3xl:grid-cols-3 gap-4">
        {productsError && (
          <div className="@2xs:col-span-2 @3xl:col-span-3">
            <Notice tone="error">The list of products could not be loaded: {productsError.message}</Notice>
          </div>
        )}

        {/* Side */}
        <div className="@2xs:col-span-2 @lg:col-span-1">
          <label htmlFor={`${id}-side`} className="block text-xs font-medium text-slate-600 mb-1">
            Side <ConfidenceDot confidence={confidences?.side} />
          </label>
          <select
            id={`${id}-side`}
            value={data.side}
            onChange={(e) => set("side", e.target.value)}
            className={`${inputCls} ${fieldClass(confidences?.side)}`}
          >
            <option value="">Select...</option>
            {withCurrent(SIDE_OPTIONS, data.side).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {/* Instrument */}
        <div className="@2xs:col-span-2 @lg:col-span-1 @3xl:col-span-2">
          <label htmlFor={`${id}-instrument`} className="block text-xs font-medium text-slate-600 mb-1">
            Instrument <ConfidenceDot confidence={confidences?.instrument} />
          </label>
          <input
            type="text"
            placeholder="Choose or type a product"
            list={`${id}-products`}
            id={`${id}-instrument`}
            value={data.instrument}
            onChange={(e) => setInstrument(e.target.value)}
            className={`${inputCls} ${fieldClass(confidences?.instrument)}`}
          />
          <datalist id={`${id}-products`}>
            {products.map((p) => (
              <option key={p.instrument} value={p.instrument}>{p.aliases.join(", ")}</option>
            ))}
          </datalist>
          {product?.delivery_point && <p className="mt-1 text-xs text-slate-600">{deliveryText(product)}</p>}
          {product?.index_priced && (
            <p className="mt-1 text-xs text-slate-600">
              Priced as a differential to {product.price_index}: above it, below it (-0.05) or 0.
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
                className={inputCls}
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
                placeholder="4.50"
                id={`${id}-strike`}
                value={data.strike}
                onChange={(e) => set("strike", e.target.value)}
                className={inputCls}
              />
            </div>
          </>
        )}

        {/* Quantity */}
        <div>
          <label htmlFor={`${id}-quantity`} className="block text-xs font-medium text-slate-600 mb-1">
            Quantity <ConfidenceDot confidence={confidences?.quantity} />
          </label>
          <input
            type="text"
            placeholder={varies ? "By month, below" : "50000"}
            disabled={varies}
            id={`${id}-quantity`}
            value={data.quantity}
            onChange={(e) => set("quantity", e.target.value)}
            className={`${inputCls} ${fieldClass(confidences?.quantity)}`}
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
            className={`${inputCls} ${fieldClass(confidences?.unit)}`}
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
            {isOption ? "Premium" : product?.index_priced ? "Differential to index" : "Price"} <ConfidenceDot confidence={confidences?.price} />
          </label>
          <input
            type="text"
            placeholder={isMarket ? "None: market order" : pricedByMonth ? "By month, below" : product?.index_priced ? "-0.05" : "3.45"}
            disabled={(isMarket || pricedByMonth) && !data.price}
            id={`${id}-price`}
            value={data.price}
            onChange={(e) => set("price", e.target.value)}
            className={`${inputCls} ${fieldClass(confidences?.price)}`}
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
            className={`${inputCls} ${fieldClass(confidences?.order_type)}`}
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
            className={`${inputCls} ${fieldClass(confidences?.counterparty)}`}
          />
          <datalist id={`${id}-counterparties`}>
            {entities.map((entity) => (
              <option key={entity.symbol} value={entity.symbol}>{entity.name}</option>
            ))}
          </datalist>
        </div>

        {/* Delivery Period */}
        <div>
          <label htmlFor={`${id}-delivery_period`} className="block text-xs font-medium text-slate-600 mb-1">
            Delivery Period <ConfidenceDot confidence={confidences?.delivery_period} />
          </label>
          <input
            type="text"
            placeholder="January 2026"
            id={`${id}-delivery_period`}
            value={data.delivery_period}
            onChange={(e) => setPeriod(e.target.value)}
            className={`${inputCls} ${fieldClass(confidences?.delivery_period)}`}
          />
          {canVary && (
            <label className="mt-2 flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={varies} onChange={(e) => setVaries(e.target.checked)} />
              Volume varies by month
            </label>
          )}
        </div>

        {/* Portfolio */}
        <div>
          <label htmlFor={`${id}-portfolio`} className="block text-xs font-medium text-slate-600 mb-1">
            Portfolio <ConfidenceDot confidence={confidences?.portfolio} />
          </label>
          <input
            type="text"
            placeholder="GAS-TRADING"
            id={`${id}-portfolio`}
            value={data.portfolio}
            onChange={(e) => set("portfolio", e.target.value)}
            className={`${inputCls} ${fieldClass(confidences?.portfolio)}`}
          />
        </div>

        {/* Book */}
        <div>
          <label htmlFor={`${id}-book`} className="block text-xs font-medium text-slate-600 mb-1">
            Book <ConfidenceDot confidence={confidences?.book} />
          </label>
          <input
            type="text"
            placeholder="GAS-BOOK-1"
            id={`${id}-book`}
            value={data.book}
            onChange={(e) => set("book", e.target.value)}
            className={`${inputCls} ${fieldClass(confidences?.book)}`}
          />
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
