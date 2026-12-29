export const RUNBOOK_SOURCE = `import { Page, PageHeader, Section, Body, Checklist, Callout, Stack, Badge, usePageStore } from "@pagewright/sdk";

const STEPS = [
  { id: "ack", label: "Acknowledge the incident and name an incident commander" },
  { id: "scope", label: "Confirm blast radius: regions, tenants, and error budget" },
  { id: "rollback", label: "Roll back the gateway deploy if it is under two hours old" },
  { id: "comms", label: "Post the customer status update" },
];

export default function Runbook() {
  const [done, setDone] = usePageStore<Record<string, boolean>>("steps", {});
  const complete = STEPS.filter((step) => done[step.id]).length;
  return (
    <Page>
      <PageHeader
        kicker="Operations"
        title="API gateway incident runbook"
        summary="Use this when regional latency or 5xx rates breach the gateway SLO."
        meta="Owner: Platform on-call · Severity 1 and 2"
      />
      <Callout tone="warn" title="Before you change traffic">
        Do not fail over a region until the blast radius is written in the incident channel.
      </Callout>
      <Section title="Triage checklist">
        <Body>{complete} of {STEPS.length} steps complete. Progress is stored on this page.</Body>
        <Stack>
          <Badge>{complete === STEPS.length ? "Ready to close" : "In progress"}</Badge>
          <Checklist
            items={STEPS}
            values={done}
            onChange={(id, checked) => setDone({ ...done, [id]: checked })}
          />
        </Stack>
      </Section>
    </Page>
  );
}
`;

export const DASHBOARD_SOURCE = `import { Page, PageHeader, Grid, Stat, Chart, Table, Section, Badge, Select, useState } from "@pagewright/sdk";

const ROWS = {
  all: [
    ["api-gateway", "Watch", "312 ms", "Platform"],
    ["billing-api", "Steady", "140 ms", "Finance"],
    ["search", "Steady", "96 ms", "Discovery"],
    ["notifications", "Degraded", "480 ms", "Messaging"],
  ],
  watch: [
    ["api-gateway", "Watch", "312 ms", "Platform"],
    ["notifications", "Degraded", "480 ms", "Messaging"],
  ],
};

export default function Dashboard() {
  const [filter, setFilter] = useState("all");
  const rows = filter === "watch" ? ROWS.watch : ROWS.all;
  return (
    <Page>
      <PageHeader
        kicker="Platform"
        title="Service health"
        summary="Live board for the current on-call shift."
        meta="Updated for the weekday morning handover"
      />
      <Grid>
        <Stat label="Open incidents" value={2} hint="1 severity 2" />
        <Stat label="p95 latency" value="312 ms" hint="Gateway SLO 250 ms" />
        <Stat label="Error rate" value="0.4%" hint="Budget remaining 61%" />
      </Grid>
      <Section title="Latency by service">
        <Chart
          label="p95 latency in milliseconds"
          items={[
            { label: "Gateway", value: 312, max: 500 },
            { label: "Billing", value: 140, max: 500 },
            { label: "Search", value: 96, max: 500 },
            { label: "Notify", value: 480, max: 500 },
          ]}
        />
      </Section>
      <Section title="Services">
        <Select
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All services" },
            { value: "watch", label: "Needs attention" },
          ]}
        />
        <Table
          columns={["Service", "Status", "p95", "Owner"]}
          rows={rows.map((row) => [row[0], <Badge>{row[1]}</Badge>, row[2], row[3]])}
        />
      </Section>
    </Page>
  );
}
`;

export const CALCULATOR_SOURCE = `import { Page, PageHeader, NumberField, Select, Stat, Grid, Stack, Callout, Body, useState } from "@pagewright/sdk";

export default function Calculator() {
  const [seats, setSeats] = useState(40);
  const [price, setPrice] = useState(28);
  const [support, setSupport] = useState("standard");
  const supportRate = support === "priority" ? 0.18 : support === "standard" ? 0.08 : 0;
  const monthly = seats * price;
  const total = Math.round(monthly * (1 + supportRate));
  return (
    <Page>
      <PageHeader
        kicker="Finance"
        title="Seat and support planner"
        summary="Estimate next quarter's workspace spend before the planning review."
        meta="Figures are planning estimates, not invoices"
      />
      <Stack>
        <NumberField label="Seats" value={seats} min={1} max={5000} onChange={setSeats} />
        <NumberField label="Price per seat" value={price} min={0} max={500} onChange={setPrice} />
        <Select
          label="Support plan"
          value={support}
          onChange={setSupport}
          options={[
            { value: "none", label: "No support uplift" },
            { value: "standard", label: "Standard · 8%" },
            { value: "priority", label: "Priority · 18%" },
          ]}
        />
      </Stack>
      <Grid>
        <Stat label="Seat subtotal" value={"$" + monthly.toLocaleString()} />
        <Stat label="Monthly total" value={"$" + total.toLocaleString()} hint="Includes support" />
        <Stat label="Annualized" value={"$" + (total * 12).toLocaleString()} />
      </Grid>
      <Callout title="Planning note">
        <Body>Priority support is required when the seat count is above 250 or the tenant is on a regulated plan.</Body>
      </Callout>
    </Page>
  );
}
`;

export const HANDOFF_SOURCE = `import { Page, PageHeader, Section, Body, List, Table, Badge, Callout } from "@pagewright/sdk";

export default function Handoff() {
  return (
    <Page>
      <PageHeader
        kicker="Operations"
        title="On-call handoff"
        summary="What the outgoing shift must leave for the next commander."
        meta="Platform and operations"
      />
      <Callout tone="info" title="Handoff window">
        Complete this page before 09:00 and 17:00 local time.
      </Callout>
      <Section title="Open items">
        <Table
          columns={["Item", "Owner", "State"]}
          rows={[
            ["Gateway latency watch", "Maya Chen", <Badge>Watch</Badge>],
            ["Invoice export retry", "Priya Shah", <Badge>Waiting</Badge>],
          ]}
        />
      </Section>
      <Section title="Checklist">
        <List items={["Incident channel summarized", "Error budget noted", "Next shift named"]} />
        <Body>If a severity 1 is open, stay on the bridge until the incoming commander acknowledges.</Body>
      </Section>
    </Page>
  );
}
`;

export const PASSING_PUSH_SOURCE = `import { Page, PageHeader, Body, ExternalLink, Callout } from "@pagewright/sdk";

export default function StatusNote() {
  return (
    <Page>
      <PageHeader
        kicker="Operations"
        title="Public status note"
        summary="Draft customer-facing note for the gateway incident."
        meta="Pending review"
      />
      <Callout tone="warn" title="Do not publish until approved">
        This note stays pending until a second person approves it.
      </Callout>
      <Body>We are investigating elevated latency on the API gateway. No customer action is required yet.</Body>
      <ExternalLink href="https://example.com/status">Open the public status page</ExternalLink>
    </Page>
  );
}
`;

export const FAILING_PUSH_SOURCE = `import { Page, PageHeader } from "@pagewright/sdk";

export default function BadPage() {
  eval("alert(1)");
  return (
    <Page>
      <PageHeader title="Unsafe page" />
      <div>raw html</div>
    </Page>
  );
}
`;

export function manifestFor(title: string, capabilities: string[], baseVersion: string | null = null): string {
  return JSON.stringify({ title, description: title, capabilities, baseVersion }, null, 2);
}
