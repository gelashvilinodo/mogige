export type Ledger = { spent: number; day: string; count: number };
export const RESERVE_MICRO_USD = 2000;
export function reserveBudget(
  existing: Ledger | undefined,
  capUsd: number,
  daily: number,
  day = new Date().toISOString().slice(0, 10),
): Ledger {
  if (
    !Number.isFinite(capUsd) ||
    capUsd <= 0 ||
    !Number.isInteger(daily) ||
    daily < 1
  )
    throw Error("AI-ის ლიმიტების კონფიგურაცია შესამოწმებელია");
  const ledger = existing ? { ...existing } : { spent: 0, day, count: 0 };
  if (ledger.day !== day) {
    ledger.day = day;
    ledger.count = 0;
  }
  if (ledger.spent + RESERVE_MICRO_USD > capUsd * 1000000)
    throw Error("თამაშისთვის AI-ის ხარჯის ლიმიტი ამოიწურა");
  if (ledger.count >= daily)
    throw Error("დღევანდელი AI შეფასებების ლიმიტი ამოიწურა");
  ledger.spent += RESERVE_MICRO_USD;
  ledger.count++;
  return ledger;
}
