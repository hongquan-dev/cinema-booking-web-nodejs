/*
 * VietQR (NAPAS 247) payload: an EMVCo merchant-presented QR that every Vietnamese banking app reads, with the account,
 * the amount and the transfer content already filled in. Built here, so showing it needs no external image service.
 */

/** EMVCo field: 2-digit id + 2-digit length + value. */
function field(id: string, value: string): string {
  if (value.length === 0 || value.length > 99) throw new Error(`VietQR: invalid length of field ${id}`);
  return id + String(value.length).padStart(2, '0') + value;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), 4 upper-case hex digits. */
export function crc16(data: string): string {
  let crc = 0xffff;
  for (const byte of Buffer.from(data, 'ascii')) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface VietQrTransfer {
  /** NAPAS BIN of the bank, e.g. 970422 (MBBank) */
  bankBin: string;
  accountNumber: string;
  /** VND, integer */
  amount: number;
  /** transfer content: letters and digits only (banks strip the rest), at most 25 characters */
  content: string;
}

export function buildVietQr({ bankBin, accountNumber, amount, content }: VietQrTransfer): string {
  if (!/^\d{6}$/.test(bankBin)) throw new Error('VietQR: the bank BIN must have 6 digits');
  if (!/^[0-9A-Za-z]{1,19}$/.test(accountNumber)) throw new Error('VietQR: invalid account number');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('VietQR: the amount must be a positive integer');
  if (!/^[0-9A-Za-z]{1,25}$/.test(content)) throw new Error('VietQR: invalid transfer content');
  const beneficiary = field('00', bankBin) + field('01', accountNumber);
  const payload =
    field('00', '01') + // payload format
    field('01', '12') + // dynamic: one payment
    field('38', field('00', 'A000000727') + field('01', beneficiary) + field('02', 'QRIBFTTA')) + // NAPAS, to an account
    field('53', '704') + // VND
    field('54', String(amount)) +
    field('58', 'VN') +
    field('62', field('08', content)) +
    '6304';
  return payload + crc16(payload);
}
