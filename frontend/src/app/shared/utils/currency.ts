const cadFormatter = new Intl.NumberFormat('en-CA', {
  style: 'currency',
  currency: 'CAD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const cadWholeDollarFormatter = new Intl.NumberFormat('en-CA', {
  style: 'currency',
  currency: 'CAD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0
});

export function formatCad(amount: number, wholeDollars = false): string {
  return (wholeDollars ? cadWholeDollarFormatter : cadFormatter).format(amount);
}
