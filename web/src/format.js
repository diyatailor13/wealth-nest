const inrFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatRupees(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${inrFormatter.format(Math.round(num))}`;
}

export function formatDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return dateStr;
  const [, year, month, day] = match;
  const monthName = MONTHS[Number(month) - 1] || month;
  return `${day} ${monthName} ${year}`;
}

export function getInitials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function formatIndianInput(raw) {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  if (!cleaned) return '';
  const [intPartRaw, ...decParts] = cleaned.split('.');
  const intDigits = intPartRaw.replace(/^0+(?=\d)/, '');
  const formattedInt = intDigits ? inrFormatter.format(Number(intDigits)) : '';
  if (decParts.length === 0) return formattedInt;
  const dec = decParts.join('').slice(0, 2);
  return `${formattedInt || '0'}.${dec}`;
}
