import { PlansBrowser, type PlanWithRelations } from "@/components/plans/plans-browser";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Modules" };

export default async function PlansPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: plans }, { data: sports }, { data: positions }, { data: profile }] = await Promise.all([
    supabase
      .from("plans")
      .select("*, sport:sports(id,name,slug), position:positions(id,name,slug,sport_id)")
      .eq("published", true)
      .order("name"),
    supabase.from("sports").select("*").order("name"),
    supabase.from("positions").select("*").order("name"),
    user ? supabase.from("profiles").select("sport_id").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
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
        initialSportId={profile?.sport_id ?? null}
      />
    </div>
  );
}
