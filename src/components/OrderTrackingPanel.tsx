import { useState } from 'react';
import { Check, CheckCircle2, Copy, ExternalLink, MapPin, Truck } from 'lucide-react';
import { buildCarrierTrackingUrl, INITIAL_COURIERS } from '../data/cmsSeeds';
import {
  getOrderStepIndex,
  normalizeOrderStatus,
  ORDER_PROGRESS_STEPS,
} from '../utils/layout';
import type { CourierPartner, OrderRecord } from '../types';

interface OrderTrackingPanelProps {
  order: OrderRecord;
  couriers?: CourierPartner[];
  compact?: boolean;
}

export function OrderTrackingPanel({
  order,
  couriers = INITIAL_COURIERS,
  compact = false,
}: OrderTrackingPanelProps) {
  const [copied, setCopied] = useState(false);
  const status = normalizeOrderStatus(order.status);
  const currentStep = getOrderStepIndex(status);

  const safeCouriers = couriers ?? INITIAL_COURIERS;
  const matchedCourier =
    safeCouriers.find((c) => c.id === order.courierId) ??
    safeCouriers.find(
      (c) => order.courier && c.name.toLowerCase() === order.courier.toLowerCase()
    );
  const carrierTrackingUrl =
    order.courierTrackingUrl ||
    buildCarrierTrackingUrl(matchedCourier?.trackingUrlTemplate, order.trackingNumber);

  const handleCopy = (code: string) => {
    try {
      navigator.clipboard.writeText(code);
    } catch {}
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="bg-white border border-neutral-200 px-5 sm:px-7 py-5 sm:py-6 space-y-5">
      {/* Courier + Tracking Number + ETA */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-[13px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-2 font-extrabold text-neutral-950">
            <Truck className="w-4 h-4 text-[#018849] shrink-0" />
            <span>{order.courier ?? 'DHL Express'}</span>
          </span>
          {order.trackingNumber && (
            <button
              type="button"
              onClick={() => handleCopy(order.trackingNumber!)}
              className="font-mono text-neutral-600 hover:text-neutral-950 inline-flex items-center gap-1.5 transition-colors"
              title="Copy tracking number"
            >
              <span>{order.trackingNumber}</span>
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#018849]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          {carrierTrackingUrl && (
            <a
              href={carrierTrackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#018849] hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Track with carrier
            </a>
          )}
        </div>
        <span className="text-neutral-700 font-semibold">
          ETA: {order.estimatedDelivery ?? 'Updating soon'}
        </span>
      </div>
      {order.dispatchNote && (
        <p className="text-xs text-neutral-600 bg-neutral-50 border border-neutral-200 px-3 py-2">
          Courier note: {order.dispatchNote}
        </p>
      )}

      {/* 5-step Horizontal Stepper */}
      {currentStep === -1 ? (
        <div className="bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700">
          This order has been {status.toLowerCase()}. Reach out to OVAII support if you need help.
        </div>
      ) : (
        <div className="pt-2 pb-1">
          <div className="grid grid-cols-5 gap-1 sm:gap-2 relative">
            {ORDER_PROGRESS_STEPS.map((step, idx) => {
              const isDelivered = status === 'Delivered';
              const completed = isDelivered ? idx <= 4 : idx < currentStep;
              const active = isDelivered ? idx === 4 : idx === currentStep;
              return (
                <div key={step.key} className="flex flex-col items-center text-center relative">
                  {idx > 0 && (
                    <div
                      className={`hidden sm:block absolute top-[15px] -left-1/2 w-full h-[2px] -z-0 ${
                        isDelivered || idx <= currentStep ? 'bg-[#018849]' : 'bg-neutral-200'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-[12px] font-extrabold border-2 transition-colors ${
                      completed
                        ? 'bg-[#018849] border-[#018849] text-white'
                        : active
                          ? 'bg-neutral-950 border-neutral-950 text-white'
                          : 'bg-white border-neutral-300 text-neutral-400'
                    }`}
                  >
                    {completed ? <Check className="w-4 h-4 stroke-[2.5]" /> : idx + 1}
                  </div>
                  <span
                    className={`mt-2.5 text-[10px] sm:text-xs leading-tight ${
                      active
                        ? 'font-extrabold text-neutral-950'
                        : completed
                          ? 'font-semibold text-[#018849]'
                          : 'text-neutral-500'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Timeline Events */}
      {!compact && order.trackingEvents && order.trackingEvents.length > 0 && (
        <div className="pt-4 border-t border-neutral-200 space-y-3">
          {order.trackingEvents.map((ev, i) => {
            const isLatest = i === order.trackingEvents!.length - 1;
            return (
              <div key={i} className="flex items-start gap-3 text-xs sm:text-[13px]">
                <CheckCircle2
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    isLatest ? 'text-[#018849]' : 'text-neutral-400'
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <p className={`font-semibold ${isLatest ? 'text-neutral-950' : 'text-neutral-800'}`}>
                    {ev.label}
                  </p>
                  <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5">
                    {ev.timestamp} · {ev.location}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Delivery Address Footer */}
      <div className="pt-3.5 border-t border-neutral-200 flex items-start gap-2.5 text-xs text-neutral-600">
        <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-neutral-500" />
        <span>
          Delivering to: {order.address}, {order.city} {order.postalCode}
        </span>
      </div>
    </div>
  );
}
