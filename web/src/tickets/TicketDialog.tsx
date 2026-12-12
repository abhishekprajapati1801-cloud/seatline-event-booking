import { Copy, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Ticket } from '../../../shared/tickets';
import { ticketStatus } from '../../../shared/tickets';
import type { ApiClient } from '../api';
import { money, timeLabel } from '../format';
import { useNow, useResource } from '../hooks';
import { Dialog, ErrorNote } from '../ui';
import { fullDate } from './format';
import './tickets.css';

function Pass({ ticket, demo }: { ticket: Ticket; demo: boolean }) {
  const [qr, setQr] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const { booking, code } = ticket;
  const { event, tickets, totalPrice } = booking;
  const now = useNow();
  useEffect(() => {
    let active = true;
    import('qrcode').then(({ default: QRCode }) =>
      QRCode.toDataURL(code, { margin: 4, scale: 10, errorCorrectionLevel: 'M' })
    ).then(image => {
      if (active) setQr(image);
    }).catch(() => {
      if (active) setError('Could not generate the QR code. Reopen this ticket to try again.');
    });
    return () => { active = false; };
  }, [code]);

  async function download() {
    setSaving(true);
    setError('');
    try {
      const { downloadPass } = await import('./pdf');
      await downloadPass(ticket, qr, demo);
    } catch {
      setError('The PDF could not be created. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setError('Select the reference under the QR code and copy it manually.');
    }
  }

  if (ticketStatus(booking, now) !== 'valid') return <ErrorNote>This ticket has expired.</ErrorNote>;
  return <>
    <section className="pass" aria-label="Booking confirmation">
      <div className="pass-banner">
        <span>{demo ? 'Seatline · Demo ticket' : 'Seatline · Confirmed'}</span>
        <h3>{event.name}</h3>
        <p>{event.venue}</p>
      </div>
      <dl className="pass-fields">
        <div><dt>Date</dt><dd>{fullDate(event.dateTime)}</dd></div>
        <div><dt>Start time</dt><dd>{timeLabel(event.dateTime)} IST</dd></div>
        <div><dt>Tickets</dt><dd>{tickets}</dd></div>
        <div><dt>Booking total</dt><dd>{money(totalPrice)}</dd></div>
      </dl>
      <div className="pass-code">
        {qr ? <img width="168" height="168" src={qr} alt="Ticket QR code" /> :
          !error && <p role="status">Preparing QR code…</p>}
        <code>{code}</code>
        <button className="text-button" onClick={copy} type="button"><Copy size={15} aria-hidden="true" />
          {copied ? 'Reference copied' : 'Copy reference'}</button>
      </div>
    </section>
    {error && <ErrorNote>{error}</ErrorNote>}
    <button className="button primary pass-download" disabled={!qr || saving} onClick={download} type="button">
      <Download size={17} aria-hidden="true" />{saving ? 'Creating PDF…' : 'Download PDF'}
    </button>
  </>;
}

export function TicketDialog({ id, client, close }: { id: string; client: ApiClient; close: () => void }) {
  const result = useResource<{ ticket: Ticket }>(client, '/bookings/' + id + '/ticket');
  return <Dialog title="Your ticket" onClose={close} busy={false}>
    {result.loading && <p role="status">Checking your reservation…</p>}
    {result.error && <ErrorNote>{result.error}</ErrorNote>}
    {result.data && <Pass ticket={result.data.ticket} demo={import.meta.env.MODE === 'demo'} />}
  </Dialog>;
}
