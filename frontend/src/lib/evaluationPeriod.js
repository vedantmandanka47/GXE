const format = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
  hour: 'numeric', minute: '2-digit', hour12: true
});

export const showIST = value => format.format(new Date(value)) + ' IST';
export const inputIST = value => value ? new Date(Date.parse(value) + 330 * 60000).toISOString().slice(0, 16) : '';

export function periodMessage(period) {
  if (period.status === 'OPEN') return 'Evaluation open until ' + showIST(period.endsAt) + '.';
  if (period.status === 'BEFORE') return 'Evaluation opens ' + showIST(period.startsAt) + '.';
  if (period.status === 'ENDED') return 'Evaluation closed on ' + showIST(period.endsAt) + '.';
  return period.message;
}
