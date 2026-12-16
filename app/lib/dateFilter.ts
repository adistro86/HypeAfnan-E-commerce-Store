export type DateRange = {
  startDate: string;
  endDate: string;
};

export type ListingDateFilters = DateRange & {
  timeFrame: string;
  tzOffset: number;
};

export const EMPTY_LISTING_FILTERS: ListingDateFilters = {
  startDate: "",
  endDate: "",
  timeFrame: "",
  tzOffset: 0,
};

export function listingFiltersDiffer(a: ListingDateFilters, b: ListingDateFilters): boolean {
  return (
    a.startDate !== b.startDate ||
    a.endDate !== b.endDate ||
    a.timeFrame !== b.timeFrame ||
    a.tzOffset !== b.tzOffset
  );
}

type DatedProduct = {
  createdAt?: string;
  timestamp?: number;
  isPromo?: boolean;
};

const pad = (value: number) => String(value).padStart(2, "0");

export function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function getTimeFrameRange(timeFrame: string, now = new Date()): DateRange {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  switch (timeFrame) {
    case "today": {
      const value = toDateString(now);
      return { startDate: value, endDate: value };
    }
    case "yesterday": {
      const value = toDateString(new Date(year, month, day - 1));
      return { startDate: value, endDate: value };
    }
    case "thisMonth":
      return {
        startDate: toDateString(new Date(year, month, 1)),
        endDate: toDateString(new Date(year, month + 1, 0)),
      };
    case "lastMonth":
      return {
        startDate: toDateString(new Date(year, month - 1, 1)),
        endDate: toDateString(new Date(year, month, 0)),
      };
    case "thisYear":
      return {
        startDate: toDateString(new Date(year, 0, 1)),
        endDate: toDateString(new Date(year, 11, 31)),
      };
    case "lastYear":
      return {
        startDate: toDateString(new Date(year - 1, 0, 1)),
        endDate: toDateString(new Date(year - 1, 11, 31)),
      };
    default:
      return { startDate: "", endDate: "" };
  }
}

export function parseDateRange(start: string | null, end: string | null): DateRange {
  const valid = (value: string | null) =>
    value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";

  const startDate = valid(start);
  const endDate = valid(end);
  return { startDate, endDate: startDate && endDate && endDate < startDate ? "" : endDate };
}

function importTime(product: DatedProduct): number | undefined {
  if (typeof product.createdAt === "string") {
    const parsed = Date.parse(product.createdAt);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (typeof product.timestamp === "number" && Number.isFinite(product.timestamp)) {
    return product.timestamp;
  }
  return undefined;
}

export function filterByDateRange<T extends DatedProduct>(
  products: T[],
  range: DateRange,
  tzOffsetMinutes = 0
): T[] {
  const { startDate, endDate } = range;
  if (!startDate && !endDate) return products;

  const offsetMs = tzOffsetMinutes * 60_000;
  return products.filter((product) => {
    if (product.isPromo) return true;
    const timestamp = importTime(product);
    if (timestamp === undefined) return false;

    const day = new Date(timestamp + offsetMs).toISOString().slice(0, 10);
    if (startDate && day < startDate) return false;
    if (endDate && day > endDate) return false;
    return true;
  });
}
