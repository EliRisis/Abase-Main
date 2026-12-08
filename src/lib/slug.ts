/** "Wide Receiver" -> "wide-receiver". Kept apart from the zod schemas so admin forms don't ship zod. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
