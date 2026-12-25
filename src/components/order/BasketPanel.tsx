"use client";

import { useId, type FormEvent } from "react";
import { Clock, Loader2, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { PaymentNotice } from "@/components/ui";
import { formatPrice } from "@/lib/format";
import { SITE } from "@/lib/site";
import type { HolidayHour } from "@/lib/business/settings-model";
import { isRestaurantOpenNow } from "@/lib/opening-hours";
import { fromMinutes, londonNow } from "@/lib/hours";
import type { BasketLine } from "./basket";
export type CheckoutDetails = { name: string; phone: string; email: string; instructions: string; company: string };

type Props = {
  idPrefix: string;
  showTitle?: boolean;
  basket: BasketLine[];
  subtotal: number;
  count: number;
  onQuantity: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
  leadTimeMinutes: number;
  details: CheckoutDetails;
  onDetails: (patch: Partial<CheckoutDetails>) => void;
  orderingEnabled: boolean;
  pausedMessage: string | null;
  holidayHours?: HolidayHour[];
  submitting: boolean;
  error: string | null;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
};

export function BasketPanel(props: Props) {
  const {
    idPrefix,
    showTitle,
    basket,
    subtotal,
    count,
    onQuantity,
    onRemove,
    leadTimeMinutes,
    details,
    onDetails,
    orderingEnabled,
    pausedMessage,
    holidayHours = [],
    submitting,
    error,
    onSubmit,
  } = props;
  const openNow = isRestaurantOpenNow(new Date(), holidayHours);
  const uid = useId();
  const fieldId = (name: string) => `${idPrefix}-${uid}-${name}`;
  // Estimated collection time = now + lead (no slot picker)
  const now = londonNow();
  const estMins = now.minutes + (leadTimeMinutes ?? 30);
  const estTime = fromMinutes(estMins % (24 * 60));
  const estDateLabel = "Today";

  return (
    <div className="p-4 sm:p-4">
      {showTitle ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold">Your collection order</h2>
          {count > 0 ? (
            <span className="rounded-full bg-gold/15 px-3 py-1 text-xs font-semibold text-gold-deep">
              {count} item{count === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>
      ) : null}

      {basket.length === 0 ? (
        <div className={`rounded-xl border border-dashed border-sand p-4 text-center ${showTitle ? "mt-4" : ""}`}>
          <ShoppingBag className="mx-auto h-6 w-6 text-gold" aria-hidden="true" />
          <p className="mt-2 font-semibold">Your basket is empty</p>
          <p className="mt-1 text-sm text-charcoal/60">Tap “Add” on any dish to start your order.</p>
        </div>
      ) : (
        <>
          <ul className={`divide-y divide-sand ${showTitle ? "mt-3" : ""}`} aria-label="Basket items">
            {basket.map((line) => (
              <li key={line.key} className="flex gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="leading-snug font-semibold">{line.name}</p>
                  {line.options.length ? (
                    <p className="mt-0.5 text-xs text-charcoal/60">{line.options.map((o) => o.choice).join(" · ")}</p>
                  ) : null}
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex items-center rounded-full border border-sand bg-white">
                      <button
                        type="button"
                        onClick={() => onQuantity(line.key, line.quantity - 1)}
                        className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-cream-dark"
                        aria-label={`Decrease quantity of ${line.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-6 text-center text-sm font-semibold">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => onQuantity(line.key, line.quantity + 1)}
                        className="grid h-8 w-8 place-items-center rounded-full transition hover:bg-cream-dark"
                        aria-label={`Increase quantity of ${line.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(line.key)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-charcoal/55 hover:text-chili"
                      aria-label={`Remove ${line.name} from basket`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                    </button>
                  </div>
                </div>
                <p className="shrink-0 font-semibold">{formatPrice(line.unitPricePence * line.quantity)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex items-center justify-between border-t border-sand pt-3 text-lg font-semibold">
            <span>Total</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
        </>
      )}

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-charcoal/85">
  <Clock className="h-4 w-4 text-gold-deep" aria-hidden="true" />
  Collection Orders
</legend>
          {!openNow ? (
  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs">
    <p className="font-semibold text-red-800">
      🔴 Online Ordering Closed
    </p>

    <p className="mt-2 text-red-700">
      We are currently closed and unable to accept online orders.
    </p>

    <p className="mt-2 text-red-700">
      Opening Hours: {SITE.hoursSummary}
    </p>
  </div>
) : (
  <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-xs">
    <p className="font-semibold text-green-800">
      🟢 Online Ordering Open — Ready in ~{leadTimeMinutes} minutes
    </p>

    <p className="mt-2 text-green-700">
      We are currently accepting collection orders.
    </p>

    <p className="mt-2 text-green-700">
      Estimated collection: <strong>{estDateLabel} at {estTime}</strong> (~{leadTimeMinutes} minutes from now). We’ll call you on the number you provide if we need longer or can do it sooner — or you can mark ready in the app when it’s done.
    </p>

    <p className="mt-2 text-green-700">
      Opening Hours: {SITE.hoursSummary}
    </p>
  </div>
)}
        </fieldset>

        <div className="rounded-xl border border-sand bg-cream-dark/30 p-3 text-sm text-charcoal/80">
          <p className="font-semibold text-charcoal">Collection time</p>
          <p className="mt-1 text-charcoal/60">No need to pick a slot — we’ll have it ready in about <strong>{leadTimeMinutes} minutes</strong> (minimum). If we need more or less time we’ll call you, and we’ll mark it ready for collection when it’s done.</p>
        </div>

        <div>
          <label htmlFor={fieldId("name")} className="label">
            Name <span className="text-chili" aria-hidden="true">*</span>
          </label>
          <input
            id={fieldId("name")}
            name="name"
            autoComplete="name"
            required
            minLength={2}
            maxLength={80}
            value={details.name}
            onChange={(e) => onDetails({ name: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label htmlFor={fieldId("phone")} className="label">
            Telephone <span className="text-chili" aria-hidden="true">*</span>
          </label>
          <input
            id={fieldId("phone")}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={25}
            value={details.phone}
            onChange={(e) => onDetails({ phone: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label htmlFor={fieldId("email")} className="label">
          Email Address <span className="text-red-600">*</span>
        </label>

          <p className="mt-1 text-sm text-charcoal/60">
          Required for order confirmation and updates.
          </p>
          <input
            id={fieldId("email")}
            name="email"
            type="email"
            autoComplete="email"
            maxLength={200}
            value={details.email}
            onChange={(e) => onDetails({ email: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label htmlFor={fieldId("instructions")} className="label">
            Special instructions <span className="font-normal text-charcoal/50">(optional)</span>
          </label>
          <textarea
            id={fieldId("instructions")}
            name="instructions"
            rows={2}
            maxLength={600}
            placeholder="Allergies, extra spicy, no peanuts…"
            value={details.instructions}
            onChange={(e) => onDetails({ instructions: e.target.value })}
            className="input resize-y"
          />
        </div>
        <div className="hidden" aria-hidden="true">
          <label htmlFor={fieldId("company")}>Company</label>
          <input
            id={fieldId("company")}
            tabIndex={-1}
            autoComplete="off"
            value={details.company}
            onChange={(e) => onDetails({ company: e.target.value })}
          />
        </div>

        <PaymentNotice compact />

        {!orderingEnabled ? (
          <p role="alert" className="rounded-xl bg-chili/10 p-3 text-sm font-medium text-chili">
            {pausedMessage || `Online ordering is paused at the moment. Please call us on ${SITE.phoneDisplay}.`}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-xl bg-chili/10 p-3 text-sm font-medium text-chili">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting || basket.length === 0 || !orderingEnabled}
          className="btn btn-gold w-full py-4 text-base"
        >
          {submitting ? (
            <>
              <Loader2 className="animate-spin" aria-hidden="true" /> Placing your order…
            </>
          ) : (
            <>Place collection order{basket.length ? ` · ${formatPrice(subtotal)}` : ""}</>
          )}
        </button>
        <p className="text-center text-xs leading-relaxed text-charcoal/55">
          Collection only from {SITE.addressLine}. Questions? Call{" "}
          <a href={SITE.phoneHref} className="font-semibold underline">
            {SITE.phoneDisplay}
          </a>
          .
        </p>
      </form>
    </div>
  );
}
