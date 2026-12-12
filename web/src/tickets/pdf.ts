import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Ticket } from '../../../shared/tickets';
import { money, timeLabel } from '../format';
import { fullDate } from './format';

// Canvas keeps Unicode venue names and the rupee sign in the browser's own fonts.
// The reference stays selectable in the PDF and the QR is embedded at full resolution.
function ticketDetails(ticket: Ticket, demo: boolean) {
  const { event, tickets, totalPrice, ticketPrice } = ticket.booking;
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.scale(3, 3);
  ctx.fillStyle = '#29183e';
  ctx.fillRect(0, 0, 480, 202);
  ctx.fillStyle = '#f8f6fd';
  ctx.fillRect(0, 202, 480, 158);
  function text(value: string, x: number, y: number, size: number, color: string, width = 420) {
    ctx!.font = '750 ' + size + 'px "Manrope Variable", sans-serif';
    ctx!.fillStyle = color;
    ctx!.fillText(value, x, y, width);
  }
  function wrap(value: string, top: number, size: number, color: string) {
    let lines: string[] = [];
    for (; size >= 11; size--) {
      ctx!.font = '750 ' + size + 'px "Manrope Variable", sans-serif';
      lines = [''];
      for (const part of value.split(/\s+/)) {
        const index = lines.length - 1;
        const combined = (lines[index] + ' ' + part).trim();
        if (lines[index] && ctx!.measureText(combined).width > 420) lines.push(part);
        else lines[index] = combined;
      }
      if (lines.length <= 2) break;
    }
    lines.forEach((line, i) => text(line, 30, top + i * (size + 4), size, color));
  }
  text('Seatline', 30, 39, 21, '#e5f49a');
  text(demo ? 'DEMO  /  SAMPLE ONLY' : 'BOOKING CONFIRMATION', 299, 37, 11, '#e5f49a', 150);
  wrap(event.name, 89, 29, '#ffffff');
  wrap(event.venue, 156, 15, '#eadffc');
  const cells = [
    ['DATE', fullDate(event.dateTime)], ['START TIME', timeLabel(event.dateTime) + ' IST'],
    ['TICKETS', tickets + ' × ' + money(ticketPrice)], ['BOOKING TOTAL', money(totalPrice)],
  ];
  cells.forEach(([label, value], i) => {
    const x = i % 2 === 0 ? 30 : 254;
    const y = i < 2 ? 233 : 299;
    text(label, x, y, 11, '#66597b');
    text(value, x, y + 24, 17, '#261936', 194);
  });
  return canvas.toDataURL('image/png');
}

export async function downloadPass(ticket: Ticket, qr: string, demo: boolean) {
  await document.fonts.ready;
  const documentPdf = await PDFDocument.create();
  documentPdf.setTitle('Seatline | ' + ticket.booking.event.name);
  documentPdf.setCreator('Seatline');
  const page = documentPdf.addPage([480, 660]);
  const summary = await documentPdf.embedPng(ticketDetails(ticket, demo));
  const image = await documentPdf.embedPng(qr);
  const font = await documentPdf.embedFont(StandardFonts.Courier);
  page.drawImage(summary, { x: 0, y: 300, width: 480, height: 360 });
  page.drawImage(image, { x: 140, y: 94, width: 200, height: 200 });
  const ink = rgb(0.16, 0.1, 0.24);
  const center = (label: string, y: number, size: number) => page.drawText(label, {
    x: (480 - font.widthOfTextAtSize(label, size)) / 2, y, font, size, color: ink,
  });
  center(ticket.code, 78, 12);
  center('Booked ' + fullDate(ticket.booking.bookedAt), 53, 10);
  center(demo ? 'Demo booking only. No admission.' : 'Subject to verification. Cancellation invalidates this ticket.', 23, 10);
  const data = await documentPdf.save();
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Seatline-' + ticket.booking.event.code + '-' + ticket.booking.id.slice(0, 8) + '.pdf';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
