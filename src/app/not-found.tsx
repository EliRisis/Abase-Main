import { Compass } from "@/components/icons";
import { NotFoundLinks } from "@/components/layout/not-found-links";

export const metadata = { title: "Page not found" };

/** 404. Next serves this with a real 404 status. */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-section px-6 py-20 text-center">
      <Compass size={36} className="text-primary-text" />
      <p className="text-label text-muted">404</p>
      <h1 className="text-display">Off the field</h1>
      <p className="max-w-sm text-body text-muted">There&apos;s nothing at this address. Check the link, or pick up where you left off.</p>
      <NotFoundLinks />
    </main>
  );
}
