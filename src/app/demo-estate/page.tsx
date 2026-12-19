import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { FormSignOut } from "@/components/layout/session-vault";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { PageHeader } from "@/components/ui/page-header";
import { Callout } from "@/components/ui/callout";
import { isSupabaseConfigured } from "@/lib/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function workspace() {
  if (!isSupabaseConfigured()) notFound();
  const client = await createSupabaseServerClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login");
  const role = user.app_metadata.demo_role;
  const id = user.app_metadata.demo_estate_id;
  if ((role !== "owner" && role !== "reviewer") || typeof id !== "string") notFound();
  return { client, id, role };
}

async function checkIn() {
  "use server";
  const { client, id, role } = await workspace();
  if (role !== "owner") notFound();
  const { error } = await client.from("demo_estates")
    .update({ last_checkin: new Date().toISOString() }).eq("id", id).select("id").single();
  if (error) throw new Error("Could not save the check-in.");
  revalidatePath("/demo-estate");
}

async function signOut() {
  "use server";
  const client = await createSupabaseServerClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw new Error("Could not sign out.");
  redirect("/login");
}

export default async function DemoEstate() {
  const { client, id, role } = await workspace();
  const { data: estate, error } = await client.from("demo_estates")
    .select("name,last_checkin").eq("id", id).single();
  if (error || !estate) throw new Error("Could not load the demonstration estate.");
  const owner = role === "owner";
  const records = owner ? await client.from("demo_records").select("title,category")
    .eq("estate_id", id).order("title") : null;
  if (records?.error) throw new Error("Could not load the demonstration records.");
  return (
    <main id="main" className="mx-auto max-w-4xl space-y-8 px-(--gutter) py-8">
      <header className="de-glass de-island flex items-center justify-between px-4 py-2">
        <DigitalEstateLogo /><form action={signOut}><FormSignOut /></form>
      </header>
      <Callout tone="warning" heading="Simulation">This workspace uses fictional estate records.</Callout>
      <PageHeader
        heading={estate.name}
        meta={owner ? "Demo estate owner" : "Demo administration · Read only"}
        description={owner ? "Practice a safety check-in and explore fictional family records." : "Review this fictional estate’s check-in status."}
      />
      <section className="de-card space-y-3 p-6">
        <h2 className="text-xl font-semibold">Safety check-in</h2>
        <p>{estate.last_checkin ? `Last confirmed on ${new Date(estate.last_checkin).toUTCString()}` : "Awaiting the first check-in."}</p>
        {owner && <form action={checkIn}><button className="rounded bg-[var(--text-primary)] px-4 py-3 text-[var(--bg)]">Confirm check-in</button></form>}
      </section>
      {owner && <section className="space-y-3"><h2 className="text-xl font-semibold">Family records</h2>
        <ul className="de-card divide-y divide-[var(--border)]">{records?.data?.map(record =>
          <li key={record.title} className="p-5"><p className="text-sm text-[var(--text-secondary)]">{record.category}</p><p>{record.title}</p></li>)}</ul>
      </section>}
    </main>
  );
}
