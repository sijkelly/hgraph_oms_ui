import { useEntities, useProducts } from "@/api/hooks";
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
  // Suggestions only: the counterparty must be the exact symbol, and the API checks it
  const { data: entities = [] } = useEntities();
  const { data: products = [], error: productsError } = useProducts();
  const product = findProduct(products, data.instrument);

  function set(field: keyof OrderFormData, value: string) {
    onChange({ ...data, [field]: value });
  }

  function setInstrument(instrument: string) {
    // A unit the newly named product cannot be in has to be chosen again
    const units = findProduct(products, instrument)?.units;
    onChange({ ...data, instrument, unit: units && !units.includes(data.unit) ? "" : data.unit });
  }

  function setOrderType(orderType: string) {
    // The API refuses a market order that carries a price
    onChange({ ...data, order_type: orderType, price: orderType === "Market" ? "" : data.price });
  }

  const isMarket = data.order_type === "Market";

  const inputCls =
    "w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-50";

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {productsError && (
        <div className="md:col-span-2 lg:col-span-3">
          <Notice tone="error">The list of products could not be loaded: {productsError.message}</Notice>
        </div>
      )}

      {/* Side */}
      <div>
        <label htmlFor="order-side" className="block text-xs font-medium text-slate-600 mb-1">
          Side <ConfidenceDot confidence={confidences?.side} />
        </label>
        <select
          id="order-side"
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
      <div className="lg:col-span-2">
        <label htmlFor="order-instrument" className="block text-xs font-medium text-slate-600 mb-1">
          Instrument <ConfidenceDot confidence={confidences?.instrument} />
        </label>
        <input
          type="text"
          placeholder="Choose or type a product"
          list="order-products"
          id="order-instrument"
          value={data.instrument}
          onChange={(e) => setInstrument(e.target.value)}
          className={`${inputCls} ${fieldClass(confidences?.instrument)}`}
        />
        <datalist id="order-products">
          {products.map((p) => (
            <option key={p.instrument} value={p.instrument}>{p.aliases.join(", ")}</option>
          ))}
        </datalist>
      </div>

      {/* Quantity */}
      <div>
        <label htmlFor="order-quantity" className="block text-xs font-medium text-slate-600 mb-1">
          Quantity <ConfidenceDot confidence={confidences?.quantity} />
        </label>
        <input
          type="text"
          placeholder="50000"
          id="order-quantity"
          value={data.quantity}
          onChange={(e) => set("quantity", e.target.value)}
          className={`${inputCls} ${fieldClass(confidences?.quantity)}`}
        />
      </div>

      {/* Unit */}
      <div>
        <label htmlFor="order-unit" className="block text-xs font-medium text-slate-600 mb-1">
          Unit <ConfidenceDot confidence={confidences?.unit} />
        </label>
        <select
          id="order-unit"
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
        <label htmlFor="order-price" className="block text-xs font-medium text-slate-600 mb-1">
          Price <ConfidenceDot confidence={confidences?.price} />
        </label>
        <input
          type="text"
          placeholder={isMarket ? "None: market order" : "3.45"}
          disabled={isMarket && !data.price}
          id="order-price"
          value={data.price}
          onChange={(e) => set("price", e.target.value)}
          className={`${inputCls} ${fieldClass(confidences?.price)}`}
        />
      </div>

      {/* Order Type */}
      <div>
        <label htmlFor="order-order_type" className="block text-xs font-medium text-slate-600 mb-1">
          Order Type <ConfidenceDot confidence={confidences?.order_type} />
        </label>
        <select
          id="order-order_type"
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
        <label htmlFor="order-counterparty" className="block text-xs font-medium text-slate-600 mb-1">
          Counterparty <ConfidenceDot confidence={confidences?.counterparty} />
        </label>
        <input
          type="text"
          placeholder="Choose or type a symbol"
          list="order-counterparties"
          id="order-counterparty"
          value={data.counterparty}
          onChange={(e) => set("counterparty", e.target.value)}
          className={`${inputCls} ${fieldClass(confidences?.counterparty)}`}
        />
        <datalist id="order-counterparties">
          {entities.map((entity) => (
            <option key={entity.symbol} value={entity.symbol}>{entity.name}</option>
          ))}
        </datalist>
      </div>

      {/* Delivery Period */}
      <div>
        <label htmlFor="order-delivery_period" className="block text-xs font-medium text-slate-600 mb-1">
          Delivery Period <ConfidenceDot confidence={confidences?.delivery_period} />
        </label>
        <input
          type="text"
          placeholder="January 2026"
          id="order-delivery_period"
          value={data.delivery_period}
          onChange={(e) => set("delivery_period", e.target.value)}
          className={`${inputCls} ${fieldClass(confidences?.delivery_period)}`}
        />
      </div>

      {/* Portfolio */}
      <div>
        <label htmlFor="order-portfolio" className="block text-xs font-medium text-slate-600 mb-1">
          Portfolio <ConfidenceDot confidence={confidences?.portfolio} />
        </label>
        <input
          type="text"
          placeholder="GAS-TRADING"
          id="order-portfolio"
          value={data.portfolio}
          onChange={(e) => set("portfolio", e.target.value)}
          className={`${inputCls} ${fieldClass(confidences?.portfolio)}`}
        />
      </div>

      {/* Book */}
      <div>
        <label htmlFor="order-book" className="block text-xs font-medium text-slate-600 mb-1">
          Book <ConfidenceDot confidence={confidences?.book} />
        </label>
        <input
          type="text"
          placeholder="GAS-BOOK-1"
          id="order-book"
          value={data.book}
          onChange={(e) => set("book", e.target.value)}
          className={`${inputCls} ${fieldClass(confidences?.book)}`}
        />
      </div>
    </div>
  );
}
