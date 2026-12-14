export type MonthDay = readonly [month: number, day: number];

export type SnowSeason = {
  start: MonthDay;
  end: MonthDay;
};

export const DEFAULT_SEASON: SnowSeason = { start: [12, 1], end: [1, 6] };

function assertMonthDay(label: string, [month, day]: MonthDay) {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError(`snowfall-dom: season ${label} month must be 1-12, got ${month}`);
  }
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new RangeError(`snowfall-dom: season ${label} day must be 1-31, got ${day}`);
  }
}

export function assertSeason(season: SnowSeason) {
  assertMonthDay("start", season.start);
  assertMonthDay("end", season.end);
}

const order = ([month, day]: MonthDay) => month * 100 + day;

export function isSnowSeason(date: Date = new Date(), season: SnowSeason = DEFAULT_SEASON): boolean {
  assertSeason(season);
  const today = order([date.getMonth() + 1, date.getDate()]);
  const start = order(season.start);
  const end = order(season.end);
  return start <= end ? today >= start && today <= end : today >= start || today <= end;
}

export function parseSeason(value: string): SnowSeason {
  const match = value.trim().match(/^(\d{1,2})-(\d{1,2})\s*(?:\.\.|to|,)\s*(\d{1,2})-(\d{1,2})$/);
  if (!match) {
    throw new SyntaxError(`snowfall-dom: season "${value}" must look like "12-01..01-06" (MM-DD..MM-DD)`);
  }
  const [, sm, sd, em, ed] = match.map(Number);
  const season: SnowSeason = { start: [sm, sd], end: [em, ed] };
  assertSeason(season);
  return season;
}
