import React, { useState } from 'react';
import { MessageSquare, X, Send, CheckCircle2 } from 'lucide-react';
import { api } from '../utils/api';

interface SupportWidgetProps {
  label?: string;
  defaultName?: string;
  defaultEmail?: string;
  hidden?: boolean;
  bottomOffsetClassName?: string;
}

export const SupportWidget: React.FC<SupportWidgetProps> = ({
  label = 'Need help?',
  defaultName = '',
  defaultEmail = '',
  hidden = false,
  bottomOffsetClassName = 'bottom-5',
}) => {
  const [open, setOpen] = useState(false);
  const [customerName, setCustomerName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [orderNumber, setOrderNumber] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [ticketId, setTicketId] = useState<string | null>(null);

  if (hidden) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.submitSupportInquiry({
        customerName: customerName.trim(),
        email: email.trim(),
        orderNumber: orderNumber.trim() || undefined,
        subject: subject.trim(),
        message: message.trim(),
      });
      setTicketId(res.inquiryId);
      setOrderNumber('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => {
            if (!customerName && defaultName) setCustomerName(defaultName);
            if (!email && defaultEmail) setEmail(defaultEmail);
            setOpen(true);
          }}
          className={`fixed ${bottomOffsetClassName} right-5 z-[95] flex items-center gap-2 bg-neutral-950 text-white px-4 py-3 text-xs font-extrabold uppercase tracking-[0.1em] shadow-xl hover:bg-neutral-800 transition-colors cursor-pointer`}
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      )}

      {open && (
        <div
          className="fixed bottom-4 right-4 z-[105] w-[calc(100vw-2rem)] max-w-sm bg-white border border-neutral-950 shadow-2xl flex flex-col max-h-[82vh]"
          role="dialog"
          aria-label="Customer support"
        >
          <div className="bg-neutral-950 text-white px-4 py-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.12em]">Customer Care</p>
              <p className="text-[11px] text-neutral-300">Ask about sizing, shipping, or an order.</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close support widget"
              className="p-1 text-neutral-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 overflow-y-auto">
            {ticketId ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#0c5d37] mx-auto" />
                <h3 className="text-sm font-extrabold text-neutral-950">Message received</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Our team will reply directly to your email address shortly.
                </p>
                <p className="text-[10px] font-mono text-neutral-500 uppercase">
                  Ref: {ticketId.slice(-8)}
                </p>
                <button
                  type="button"
                  onClick={() => setTicketId(null)}
                  className="mt-2 border border-neutral-950 px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.1em] hover:bg-neutral-950 hover:text-white cursor-pointer"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                      Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      className="w-full border border-neutral-300 px-2.5 py-2 text-xs focus:border-neutral-950 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                      Order # (optional)
                    </label>
                    <input
                      type="text"
                      value={orderNumber}
                      onChange={(e) => setOrderNumber(e.target.value)}
                      placeholder="e.g. OV-1042"
                      className="w-full border border-neutral-300 px-2.5 py-2 text-xs focus:border-neutral-950 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full border border-neutral-300 px-2.5 py-2 text-xs focus:border-neutral-950 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    Topic *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Size advice, order update, returns..."
                    className="w-full border border-neutral-300 px-2.5 py-2 text-xs focus:border-neutral-950 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                    Message *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full border border-neutral-300 px-2.5 py-2 text-xs focus:border-neutral-950 focus:outline-none resize-none"
                  />
                </div>

                {error && <p className="text-[11px] font-medium text-rose-700">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 bg-neutral-950 text-white py-2.5 text-[11px] font-extrabold uppercase tracking-[0.12em] hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? 'Sending...' : 'Send message'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};
