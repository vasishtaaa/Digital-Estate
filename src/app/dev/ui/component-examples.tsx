"use client";

import { useState } from "react";
import { LockKeyhole, Search } from "lucide-react";
import { ThemeControl } from "@/components/layout/theme-control";
import { EstateExamples } from "./estate-examples";
import {
  AlertDialog, Avatar, AvatarStack, Badge, Breadcrumbs, Button, Callout, Card, Checkbox, Combobox,
  CopyButton, Dialog, DialogContent, DialogTrigger, DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, EmptyState, FieldLabel, FormField,
  IconButton, Input, Kbd, OtpInput, PageHeader, Pagination, PasswordInput, Popover, PopoverContent,
  PopoverTrigger, Progress, RadioGroup, RelativeTime, Seal, Section, Select, SelectContent,
  SelectItem, SelectTrigger, SelectValue, Sheet, SheetContent, SheetTrigger, Skeleton, Stat,
  StatusPill, Stepper, Switch, Table, Tabs, TabsContent, TabsList, TabsTrigger, Textarea,
  Timeline, TimelineItem, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/components/ui";

const categories = [
  { value: "letter", label: "Family letter" },
  { value: "policy", label: "Insurance policy" },
  { value: "records", label: "Household records" },
  { value: "archived", label: "Archived", disabled: true },
];
const people = [
  { id: "mira", name: "Mira Roy" },
  { id: "arjun", name: "Arjun Roy" },
  { id: "elaine", name: "Elaine Green" },
];
const assets = [
  { id: "house", title: "Household records", status: "Sealed", files: 2 },
  { id: "letter", title: "Family letter", status: "Draft", files: 1 },
];

export function ComponentExamples() {
  const [selected, setSelected] = useState("");
  const [choice, setChoice] = useState("monthly");
  const [page, setPage] = useState(1);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [message, setMessage] = useState("");

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-(--gutter) py-10">
      <PageHeader
        heading="DigitalEstate design system"
        description="Preview shared controls and status treatments in light, dark, or system mode."
        action={<ThemeControl />}
        meta={<Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Design system" }]} />}
      />

      <section aria-label="Material samples" className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <Card material="priority" className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-accent"><LockKeyhole aria-hidden className="size-4" /> Sealed</div>
          <h2>Vance family archive</h2>
          <p className="text-ink-muted">Eleanor assigned her life insurance policy to Marcus. The contents stay private until release.</p>
          <Dialog>
            <DialogTrigger asChild><Button type="button">Review sample access</Button></DialogTrigger>
            <DialogContent heading="Marcus Vance" description="Sample access after release">
              <p>Marcus can view and download the policy. Other family records stay sealed.</p>
            </DialogContent>
          </Dialog>
        </Card>
        <div className="grid content-center gap-4">
          <Card material="glass" className="flex items-center justify-between gap-3">
            <span>Liquid glass</span>
            <Seal state="sealed" decorative className="de-glass de-lens" />
          </Card>
          <Card material="raised" className="space-y-1">
            <h3 className="font-semibold">Raised surface</h3>
            <p className="text-sm text-ink-muted">Use for an inspector or an overlay.</p>
          </Card>
        </div>
      </section>

      <Section aria-labelledby="actions">
        <h2 id="actions">Actions</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button">Save changes</Button>
          <Button type="button" variant="secondary">Cancel</Button>
          <Button type="button" variant="ghost">View details</Button>
          <Button type="button" variant="danger">Revoke access</Button>
          <Button type="button" variant="link">Read policy</Button>
          <Button type="button" loading>Saving</Button>
          <Button type="button" disabled>Unavailable</Button>
          <IconButton type="button" aria-label="Search archive"><Search aria-hidden className="size-4" /></IconButton>
          <CopyButton text="Sample archive" aria-label="Copy sample archive" />
          <span className="text-sm text-ink-muted">Shortcut <Kbd>Ctrl K</Kbd></span>
        </div>
      </Section>

      <Section aria-labelledby="forms">
        <h2 id="forms">Fields and choices</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <Card className="space-y-4">
            <FormField label="Archive name" controlId="sample-archive" hint="Use a name your family will recognize." required>
              {(attributes) => <Input {...attributes} placeholder="Family archive" />}
            </FormField>
            <FormField label="Notes" error="Enter a short description.">
              {(attributes) => <Textarea {...attributes} rows={2} />}
            </FormField>
            <FormField label="Password" hint="A longer passphrase is easier to remember.">
              {(attributes) => <PasswordInput {...attributes} autoComplete="new-password" showStrength />}
            </FormField>
            <FormField label="Verification code">
              {(attributes) => <OtpInput {...attributes} />}
            </FormField>
          </Card>
          <Card className="space-y-4">
            <div>
              <FieldLabel htmlFor="sample-category">Asset category</FieldLabel>
              <Select defaultValue="letter">
                <SelectTrigger id="sample-category"><SelectValue placeholder="Choose a category" /></SelectTrigger>
                <SelectContent>
                  {categories.map((item) => <SelectItem value={item.value} key={item.value} disabled={item.disabled}>{item.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <FormField label="Search categories">
              {(attributes) => <Combobox {...attributes} value={selected} options={categories} onValueChange={setSelected} placeholder="Search and select" />}
            </FormField>
            <label className="flex min-h-11 items-center gap-2.5 text-sm"><Checkbox defaultChecked /> Include sealed files</label>
            <div className="flex items-center gap-2.5"><Switch id="sample-reminders" defaultChecked /><FieldLabel htmlFor="sample-reminders">Send reminders</FieldLabel></div>
            <RadioGroup legend="How often" options={[{ label: "Weekly", value: "weekly" }, { label: "Monthly", value: "monthly" }]} value={choice} onValueChange={setChoice} />
          </Card>
        </div>
      </Section>

      <Section aria-labelledby="feedback">
        <h2 id="feedback">Status and feedback</h2>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone="emerald">Sealed</StatusPill>
          <StatusPill tone="amber">Waiting</StatusPill>
          <StatusPill tone="rose">Blocked</StatusPill>
          <StatusPill tone="sky">Information</StatusPill>
          <Badge>Draft</Badge>
          <Seal state="sealed" /><Seal state="pending" /><Seal state="unsealed" />
          <Avatar name="Mira Roy" />
          <AvatarStack people={people} limit={2} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Callout heading="Two-step verification is on" tone="success">Keep your recovery details somewhere safe.</Callout>
          <Callout heading="Verification starts soon" tone="warning">Confirm that you are available to keep this vault sealed.</Callout>
          <Callout heading="Access was revoked" tone="danger">The recipient can no longer open these files.</Callout>
          <Callout heading="Who can see this?" tone="info">Only the people assigned to this file can see it after release.</Callout>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Stat label="Vault storage" value="18 MB" detail="of 100 MB" />
            <Progress value={18} max={100} aria-label="Vault storage used" />
          </div>
          <div aria-label="Loading assets" role="status" className="space-y-2">
            <Skeleton shape="line" className="w-1/2" />
            <Skeleton className="h-14" />
          </div>
        </div>
        <EmptyState title="No files yet" description="Add a file to start your archive." action={<Button type="button">Add a file</Button>} />
      </Section>

      <Section aria-labelledby="overlays">
        <h2 id="overlays">Navigation and overlays</h2>
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild><Button type="button" variant="secondary">Open dialog</Button></DialogTrigger>
            <DialogContent heading="Estate details" description="This information is visible only to the estate owner." />
          </Dialog>
          <AlertDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            trigger={<Button type="button" variant="secondary">Open confirmation</Button>}
            heading="Revoke access for Mira?"
            description="Mira will lose access to the files in this grant."
            confirmLabel="Revoke access for Mira"
            onConfirm={() => { setMessage("Sample access revoked."); setConfirmOpen(false); }}
          />
          <Sheet>
            <SheetTrigger asChild><Button type="button" variant="secondary">Open sheet</Button></SheetTrigger>
            <SheetContent heading="Asset details" description="A sheet can show details without leaving the current view." />
          </Sheet>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="secondary">More actions</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>Asset actions</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setMessage("Sample item selected.")}>Edit details</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem disabled>Remove file</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Popover>
            <PopoverTrigger asChild><Button type="button" variant="secondary">Open popover</Button></PopoverTrigger>
            <PopoverContent aria-label="Sample notification">You have one new notification.</PopoverContent>
          </Popover>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild><Button type="button" variant="secondary">Show hint</Button></TooltipTrigger>
              <TooltipContent>Only the recipients you assign can open this file.</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <p aria-live="polite" className="text-sm text-ink-muted">{message}</p>
        <Tabs defaultValue="recent">
          <TabsList aria-label="Example views">
            <TabsTrigger value="recent">Recent</TabsTrigger>
            <TabsTrigger value="all">All activity</TabsTrigger>
          </TabsList>
          <TabsContent value="recent">Recent activity</TabsContent>
          <TabsContent value="all">All activity, including older events</TabsContent>
        </Tabs>
      </Section>

      <Section aria-labelledby="records">
        <h2 id="records">Records and workflow</h2>
        <Table
          caption="Example archive assets"
          rows={assets}
          rowKey={(row) => row.id}
          columns={[
            { id: "asset", label: "Asset", cell: (row) => row.title },
            { id: "status", label: "Status", cell: (row) => row.status },
            { id: "files", label: "Files", cell: (row) => row.files, numeric: true },
          ]}
        />
        <Pagination page={page} pageCount={3} onPageChange={setPage} />
        <Stepper
          aria-label="Example request stages"
          steps={[{ id: "submitted", label: "Submitted" }, { id: "review", label: "In review" }, { id: "released", label: "Released" }]}
          current={1}
        />
        <Timeline aria-label="Example timeline">
          <TimelineItem>
            <p className="font-medium">Verification started</p>
            <RelativeTime date="2025-04-02T09:00:00Z" now={1743757200000} className="text-sm text-ink-muted" />
          </TimelineItem>
          <TimelineItem><p className="font-medium">Request received</p></TimelineItem>
        </Timeline>
      </Section>
      <EstateExamples />
    </main>
  );
}
