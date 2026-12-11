import { PlansBrowser, type PlanWithRelations } from "@/components/plans/plans-browser";
import { requireOnboardedProfile } from "@/lib/auth/require-profile";

export const metadata = { title: "Modules" };

export default async function PlansPage() {
  // the (app) layout already loaded the signed-in profile; this reuses it (cached per render)
  const { supabase, profile } = await requireOnboardedProfile();

  const [{ data: plans }, { data: sports }, { data: positions }] = await Promise.all([
    supabase
      .from("plans")
      .select("*, sport:sports(id,name,slug), position:positions(id,name,slug,sport_id)")
      .eq("published", true)
      .order("name"),
    supabase.from("sports").select("*").order("name"),
    supabase.from("positions").select("*").order("name"),
  ]);

  return (
    <div className="flex flex-col gap-page">
      <div>
        <h1 className="text-title">Modules</h1>
        <p className="mt-1 text-body text-muted">
          Multi-week add-ons for your sport and position. Run one next to your program for extra work on one area.
        </p>
      </div>
      <PlansBrowser
        plans={(plans ?? []) as PlanWithRelations[]}
        sports={sports ?? []}
        positions={positions ?? []}
        initialSportId={profile.sport_id ?? null}
      />
    </div>
  );
}
