"use client";

import { RouteLoader } from "@/components/layout/workspace-loader";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, FileLock2, ShieldCheck, UserPlus } from "lucide-react";
import { Button, FieldLabel, Input } from "@/components/ui/primitives";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { CopyButton } from "@/components/ui/copy-button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { ConfirmedAction } from "@/components/estate/confirmed-action";
import { useToast } from "@/components/providers/toast-provider";
import type { Asset, AssetPermission, Beneficiary, PermissionLevel, TrustedVerifier } from "@/types/database";
import s from "./relationships.module.css";

type Role = "beneficiary" | "verifier";
type Person = Beneficiary | TrustedVerifier;
type Directory = {
  estateId: string;
  people: Person[];
  required: number;
  assets: Asset[];
  permissions: AssetPermission[];
};

const levels = { view: "View only", download: "Download only", view_and_download: "View and download" };
const active = (p: Person) => p.status === "accepted" || p.status === "invited";

async function read(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal, cache: "no-store" });
  if (!res.ok) throw new Error();
  return res.json();
}

export function PeopleWorkspace({ role }: { role: Role }) {
  const verifier = role === "verifier";
  const endpoint = verifier ? "/api/verifiers" : "/api/beneficiaries";
  const { toast } = useToast();
  const [data, setData] = useState<Directory>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(n => n + 1);
  const [assign, setAssign] = useState(false);
  const [personId, setPersonId] = useState("");
  const [assetId, setAssetId] = useState("");
  const [level, setLevel] = useState<PermissionLevel>("view");
  const [invitation, setInvitation] = useState<{ name: string; url: string }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([read(endpoint, signal), verifier ? null : read("/api/vault/assets", signal)])
      .then(([directory, vault]) => {
        if (signal.aborted) return;
        if (!directory.estate?.id) throw new Error();
        setData({
          estateId: directory.estate.id,
          people: verifier ? directory.verifiers : directory.beneficiaries,
          required: directory.requiredApprovals,
          assets: vault?.assets ?? [],
          permissions: (directory.permissions ?? []).filter((p: AssetPermission) => !p.revoked_at),
        });
        setFailed(false);
      }).catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision, endpoint, verifier]);

  useEffect(() => {
    if (data && revision === 0 && !verifier && location.hash === "#invite-beneficiary") {
      document.getElementById("invite-beneficiary")?.scrollIntoView();
    }
  }, [data, revision, verifier]);

  if (failed) return <Callout tone="danger" role="alert" heading="Couldn’t load your people">
    <Button onClick={refresh} variant="secondary">Try again</Button>
  </Callout>;
  if (!data) return <RouteLoader />;

  const { people, required, permissions, assets, estateId } = data;
  const eligible = people.filter(active);
  const accepted = eligible.filter(p => p.status === "accepted").length;
  const missing = required - accepted;
  const assetMap = new Map(assets.map(asset => [asset.id, asset]));
  const recipient = eligible.find(p => p.id === personId);
  const existing = permissions.find(p => p.beneficiary_id === personId && p.asset_id === assetId);
  const eligibleIds = new Set(eligible.map(p => p.id));
  const assigned = new Set<string>();
  const byPerson = new Map<string, AssetPermission[]>();
  for (const permission of permissions) {
    if (!eligibleIds.has(permission.beneficiary_id) || !assetMap.has(permission.asset_id)) continue;
    assigned.add(permission.asset_id);
    const items = byPerson.get(permission.beneficiary_id) ?? [];
    items.push(permission);
    byPerson.set(permission.beneficiary_id, items);
  }
  const ordered = [...eligible, ...people.filter(p => !active(p))];

  function showForm(assigning: boolean, id = "") {
    setError("");
    setAssign(assigning);
    if (assigning && id) {
      setPersonId(id);
      setAssetId("");
      setLevel("view");
    }
    requestAnimationFrame(() => {
      const form = document.getElementById(assigning ? "assign-asset" : "invite-" + role);
      form?.focus({ preventScroll: true });
      form?.scrollIntoView({ block: "nearest" });
    });
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const assigning = form.id === "assign-asset";
    if (assigning && (!recipient || !assetMap.has(assetId))) return;
    setBusy(true);
    setError("");
    if (!assigning) setInvitation(undefined);
    try {
      const res = await fetch(assigning ? "/api/permissions" : endpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assigning ? { estateId, assetId, beneficiaryId: personId, permissionLevel: level } : { estateId, ...fields }),
      });
      const result = await res.json();
      if (!res.ok) {
        setError(result.error || "Couldn’t save changes. Check your details and try again.");
        return;
      }
      if (assigning) {
        setAssetId("");
        setLevel("view");
      } else {
        form.reset();
        if (result.invitationUrl) setInvitation({ name: String(fields.fullName), url: new URL(result.invitationUrl, location.origin).href });
      }
      toast({ kind: "success", title: assigning ? "Asset permission saved" : "Invitation created" });
      refresh();
    } catch {
      setError("Couldn’t confirm the change. Check your connection and refresh before retrying.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, permission = false) {
    const url = permission ? `/api/permissions?permissionId=${id}&estateId=${estateId}` : `${endpoint}?${role}Id=${id}`;
    const response = await fetch(url, { method: "DELETE" });
    if (!response.ok) throw new Error();
    if (!permission) {
      if (id === personId) setPersonId("");
      setInvitation(undefined);
    }
    toast({ kind: "success", title: permission ? "Permission revoked" : verifier ? "Verifier removed" : "Beneficiary revoked" });
    refresh();
  }

  return (
    <div className={s.page}>
      <header className={s.header}>
        <div>
          <p>{verifier ? "Emergency access" : "Your people"}</p>
          <h1>{verifier ? "Trusted Verifiers" : "Beneficiaries"}</h1>
        </div>
        <Link className={s.link} href={verifier ? "/dashboard/checkins" : "/dashboard/vault"}>
          {verifier ? "Review check-in rules" : "Open vault"} <ArrowRight size={16} aria-hidden />
        </Link>
      </header>
      <div className={s.split}>
        <div className={s.directory}>
          <section className={s.summary + " de-priority"}>
            <div>
              <h2>{verifier ? missing > 0 ? `You need ${missing} more ${missing === 1 ? "verifier" : "verifiers"}` : "Your review team is in place"
                : "What will each person receive?"}</h2>
              <p>{verifier ? `Your rules require ${required} independent ${required === 1 ? "approval" : "approvals"}. Verifying a request gives no access to your files.`
                : "Choose the records each person may open after access is granted. An invitation alone shares nothing."}</p>
            </div>
            <div className={s.figure}>
              <strong>{verifier ? accepted : assigned.size} <span>/ {verifier ? required : assets.length}</span></strong>
              {verifier ? "Accepted / required" : "Assets assigned"}
            </div>
          </section>
          <div className={s.row}>
            <h2>{verifier ? "Your review team" : "People & assignments"}</h2>
            <button className={s.link} disabled={busy} onClick={() => showForm(false)}><UserPlus size={17} aria-hidden />Invite {role}</button>
          </div>
          {!people.length && <p className={s.empty}>{verifier ? "Start with someone who could independently confirm an emergency." : "Invite someone you want to leave a record to. You can decide what to share later."}</p>}
          <ul>{ordered.map(person => {
            const items = byPerson.get(person.id) ?? [];
            return <li key={person.id} className={s.member + " de-entry"}>
              <div className={s.profile}>
                <span className={s.avatar} aria-hidden>{person.full_name.trim().split(/\s+/).slice(0,2).map(word => word[0]).join("")}</span>
                <div><h3>{person.full_name}</h3><p>{person.relationship}</p></div>
                <Badge className="capitalize" tone={person.status === "accepted" ? "emerald" : person.status === "invited" ? "amber" : "zinc"}>{person.status}</Badge>
                {active(person) && <ConfirmedAction
                  trigger={<Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={`Remove ${person.full_name}`}>Remove</Button>}
                  heading={`Remove ${person.full_name}?`}
                  consequence={verifier ? "They will no longer review emergency requests for this estate." : "Their future access and current grants for this estate will be revoked."}
                  confirmLabel={verifier ? "Remove verifier" : "Revoke access"} onConfirm={() => remove(person.id)} />}
              </div>
              {!verifier && active(person) && <div className={s.assignments}>
                <details>
                  <summary><ChevronDown size={16} aria-hidden />{items.length} {items.length === 1 ? "asset" : "assets"} assigned</summary>
                  {items.map(p => <div key={p.id} className={s.permission}>
                    <Link href={`/dashboard/vault/${p.asset_id}`}>{assetMap.get(p.asset_id)?.name}</Link>
                    <span>{levels[p.permission_level]}</span>
                    <ConfirmedAction trigger={<Button variant="ghost" size="sm" disabled={busy}>Revoke</Button>}
                      heading={`Revoke access to ${assetMap.get(p.asset_id)?.name}?`}
                      consequence={`${person.full_name} will lose this assignment. Their other assignments will stay in place.`}
                      confirmLabel="Revoke permission" onConfirm={() => remove(p.id, true)} />
                  </div>)}
                  {!items.length && <p>Choose an asset to start their list.</p>}
                </details>
                <button className={s.link} disabled={busy} aria-label={`Assign asset to ${person.full_name}`}
                  onClick={() => showForm(true, person.id)}>Assign asset <ArrowRight aria-hidden size={14} /></button>
              </div>}
            </li>;
          })}</ul>
        </div>
        <aside className={s.panel}>
          {!verifier && <div className={s.switcher + " de-glass"} role="group" aria-label="Beneficiary actions">
            <button disabled={busy} aria-pressed={!assign} onClick={() => showForm(false)}>Invite</button>
            <button disabled={busy} aria-pressed={assign} onClick={() => showForm(true)}>Assign asset</button>
          </div>}
          <form hidden={assign} id={"invite-" + role} tabIndex={-1} onSubmit={submit}>
            <h2>{verifier ? "Invite a verifier" : "Invite a beneficiary"}</h2>
            <p>{verifier ? "Choose someone your family could reach when you can’t answer." : "Who would you want to have a copy of an important document?"}</p>
            <fieldset disabled={busy}>
              <div><FieldLabel htmlFor="fullName">Full name</FieldLabel><Input id="fullName" name="fullName" minLength={2} maxLength={120} required /></div>
              <div><FieldLabel htmlFor="email">Email address</FieldLabel><Input type="email" id="email" name="email" required /></div>
              <div><FieldLabel htmlFor="relationship">Relationship</FieldLabel><Input id="relationship" name="relationship" minLength={2} maxLength={80} required placeholder={verifier ? "Family friend, lawyer or doctor" : "Partner, child or friend"} /></div>
              <Button loading={busy} type="submit"><UserPlus size={17} aria-hidden />Send invitation</Button>
            </fieldset>
            {invitation && <Callout className="mt-4" tone="success" heading={`Invitation for ${invitation.name}`}>
              <CopyButton text={invitation.url} label="Copy invitation link" />
            </Callout>}
          </form>
          {assign && <form id="assign-asset" tabIndex={-1} onSubmit={submit}>
            <h2>Assign an asset</h2>
            {!assets.length ? <Link href="/dashboard/vault/new" className={s.link}>Add a vault asset first <ArrowRight size={16} /></Link>
              : !eligible.length ? <button type="button" className={s.link} onClick={() => showForm(false)}>Invite a beneficiary first</button>
              : <fieldset disabled={busy}>
                <div><FieldLabel htmlFor="pBen">Beneficiary</FieldLabel>
                  <Select value={recipient?.id ?? ""} onValueChange={value => { setPersonId(value); setAssetId(""); setLevel("view"); }}>
                    <SelectTrigger id="pBen"><SelectValue placeholder="Choose a person" /></SelectTrigger>
                    <SelectContent className="de-glass max-w-[calc(100vw-1.5rem)] [overflow-wrap:anywhere]">{eligible.map(p => <SelectItem key={p.id} value={p.id}>{p.full_name} · {p.relationship}</SelectItem>)}</SelectContent>
                  </Select></div>
                <div><FieldLabel htmlFor="pAsset">Vault asset</FieldLabel>
                  <Select value={assetId} disabled={!recipient} onValueChange={value => {
                    setAssetId(value);
                    setLevel(permissions.find(p => p.beneficiary_id === personId && p.asset_id === value)?.permission_level ?? "view");
                  }}>
                    <SelectTrigger id="pAsset"><SelectValue placeholder="Choose a record" /></SelectTrigger>
                    <SelectContent className="de-glass max-w-[calc(100vw-1.5rem)] [overflow-wrap:anywhere]">{assets.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
                  </Select></div>
                <div><FieldLabel htmlFor="pLvl">Permission</FieldLabel>
                  <Select value={level} onValueChange={value => setLevel(value as PermissionLevel)}>
                    <SelectTrigger id="pLvl"><SelectValue /></SelectTrigger>
                    <SelectContent className="de-glass max-w-[calc(100vw-1.5rem)] [overflow-wrap:anywhere]">{Object.entries(levels).map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                  </Select></div>
                <Button type="submit" loading={busy} disabled={!recipient || !assetId}>{existing ? "Update permission" : "Save assignment"}</Button>
              </fieldset>}
          </form>}
          {error && <Callout className="mt-4" tone="danger" role="alert">{error}</Callout>}
          <div className={s.note}>{verifier ? <ShieldCheck size={19} aria-hidden /> : <FileLock2 size={19} aria-hidden />}
            {verifier ? "Only people who accept their invitation count toward your review team." : "You can change or revoke an assignment from the person’s list."}</div>
        </aside>
      </div>
    </div>
  );
}
