const publishedDateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function formatPublishedDate(value) {
  if (!value) return "Tanggal tidak tersedia";

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Tanggal tidak tersedia"
    : publishedDateFormatter.format(date);
}
