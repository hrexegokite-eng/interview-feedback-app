function validDateParts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseLateAttendanceDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return validDateParts(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    return validDateParts(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }
  if (typeof value !== 'string') return '';

  const text = value.trim();
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(text);
  if (match) return validDateParts(Number(match[1]), Number(match[2]), Number(match[3]));

  match = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);
  if (match) return validDateParts(Number(match[3]), Number(match[2]), Number(match[1]));

  match = /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/.exec(text);
  if (match) {
    const month = new Date(`${match[2]} 1, 2000`).getMonth() + 1;
    if (month > 0) return validDateParts(Number(match[3]), month, Number(match[1]));
  }
  return '';
}

export function normalizeLateEmployeeName(value) {
  return String(value || '').trim().toLocaleLowerCase('en');
}

export function ordinalOccurrence(value) {
  const lastTwo = value % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${value}th`;
  if (value % 10 === 1) return `${value}st`;
  if (value % 10 === 2) return `${value}nd`;
  if (value % 10 === 3) return `${value}rd`;
  return `${value}th`;
}
