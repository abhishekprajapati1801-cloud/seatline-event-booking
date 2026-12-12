import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Verification } from '../../../shared/tickets';
import { ApiError, errorMessage } from '../api';
import type { ApiClient } from '../api';
import { Dialog, ErrorNote, TextField } from '../ui';

const labels = {
  valid: 'Valid ticket', expired: 'Event started', cancelled: 'Booking cancelled', removed: 'Event removed',
};

export function VerifyTicket({ client, close }: { client: ApiClient; close: () => void }) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<Verification>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function check(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setResult(undefined);
    setError('');
    try {
      const response = await client<{ verification: Verification }>('/bookings/verify', {
        method: 'POST', body: { code },
      });
      setResult(response.verification);
    } catch (reason) {
      setError(reason instanceof ApiError && reason.fields.code ? reason.fields.code : errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }
  return <Dialog title="Verify ticket" onClose={close} busy={busy}>
    <form onSubmit={check} className="form-stack">
      <p className="muted">Paste the reference from a ticket or use a QR scanner. Checking a ticket does not mark it as used.</p>
      <TextField label="Ticket reference" placeholder="SL1:…" required maxLength={64} value={code} disabled={busy}
        onChange={e => { setCode(e.target.value); setResult(undefined); setError(''); }} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {result && <div className="pass-check" role="status">
        <span className={'status-pill ' + (result.status === 'valid' ? 'confirmed' : 'cancelled')}>{labels[result.status]}</span>
        <strong>{result.eventName}</strong>
        <span>{result.eventCode} · {result.tickets} {result.tickets === 1 ? 'ticket' : 'tickets'}</span>
      </div>}
      <button className="button primary" disabled={busy || !code.trim()}>{busy ? 'Checking…' : 'Check ticket'}</button>
    </form>
  </Dialog>;
}
