import { useEffect, useMemo, useState } from "react";
import type { AppBackend, PageNode, ReviewDetail, SpaceInfo, UserInfo } from "./backend";
import { SandboxFrame } from "./SandboxFrame";
import { diffLines } from "./diff";

type View = "pages" | "reviews" | "tokens" | "audit" | "guidelines" | "admin" | "history";

export function App({
  backend,
  demoSrcDoc,
}: {
  backend: AppBackend;
  demoSrcDoc?: (versionId: string) => string | null;
}) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [ready, setReady] = useState(false);
  const [devOidc, setDevOidc] = useState(false);
  const [spaces, setSpaces] = useState<SpaceInfo[]>([]);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [tree, setTree] = useState<PageNode[]>([]);
  const [pageId, setPageId] = useState<string | null>(null);
  const [view, setView] = useState<View>("pages");
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  async function refresh() {
    const me = await backend.me();
    setUser(me.user);
    setDevOidc(me.devOidc);
    if (me.user) {
      const nextSpaces = await backend.spaces();
      setSpaces(nextSpaces);
      setSpaceId((current) => current ?? nextSpaces[0]?.id ?? null);
    }
    setReady(true);
  }

  useEffect(() => {
    void refresh().catch((err: Error) => {
      setError(err.message);
      setReady(true);
    });
  }, [backend]);

  async function reloadTree() {
    if (!spaceId) return;
    setTree(await backend.tree(spaceId));
  }

  useEffect(() => {
    if (!spaceId || !user) return;
    void reloadTree().catch((err: Error) => setError(err.message));
  }, [backend, spaceId, user, view]);

  if (!ready) return <p className="signin">Loading Pagewright…</p>;

  if (!user) {
    return (
      <div className="signin">
        <div className="signin-card glass">
          <p className="page-kicker">Enterprise wiki</p>
          <h1>Pagewright</h1>
          <p>Your AI writes a page over MCP. Pagewright checks it. A second person approves it before anyone can use it.</p>
          {backend.kind === "demo" ? (
            <>
              <p className="banner">In-browser demo with fictional data. Nothing is saved.</p>
              <ol>
                <li>Enter as Maya Chen and open a sample page.</li>
                <li>Use Simulate passing push. The page stays unpublished.</li>
                <li>Switch to Jonah Ellis, open Review, and approve it.</li>
              </ol>
              <div className="row">
                {backend.demoUsers?.map((demoUser) => (
                  <button
                    key={demoUser.id}
                    className="btn btn-primary"
                    onClick={() => void backend.switchUser?.(demoUser.id).then(refresh)}
                  >
                    Enter as {demoUser.displayName}
                  </button>
                ))}
                <a className="btn docs-link" href="./docs/index.html">Read the docs</a>
              </div>
            </>
          ) : (
            <>
              <p>Sign in with your organization identity provider. There is no password path.</p>
              {devOidc ? <p className="muted">Local development sign-in is enabled.</p> : null}
              <a className="btn btn-primary" href={backend.loginUrl()}>
                Sign in
              </a>
            </>
          )}
          {error ? <p className="pill pill-bad">{error}</p> : null}
        </div>
      </div>
    );
  }

  const space = spaces.find((item) => item.id === spaceId) ?? null;
  const docsHref = backend.kind === "demo" ? "./docs/index.html" : null;

  return (
    <>
      <header className="shell-mast glass">
        <p className="brand">
          Pagewright
          <span>{space?.name ?? "No space"} · {space?.role ?? "member"}</span>
        </p>
        <div className="persona">
          {backend.kind === "demo" ? (
            <label className="persona">
              <span className="persona-label">Signed in as</span>
              <select
                aria-label="Demo persona"
                value={user.id}
                onChange={(event) => void backend.switchUser?.(event.target.value).then(refresh)}
              >
                {backend.demoUsers?.map((demoUser) => (
                  <option key={demoUser.id} value={demoUser.id}>
                    {demoUser.displayName} · {demoUser.role}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span>{user.displayName}</span>
          )}
          <button className="btn" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
            {theme === "light" ? "Dark" : "Light"}
          </button>
          {docsHref ? <a className="btn" href={docsHref}>Docs</a> : null}
          {backend.kind !== "demo" ? (
            <button className="btn" onClick={() => void backend.logout().then(() => location.reload())}>Sign out</button>
          ) : null}
        </div>
      </header>
      <div className="app">
        <aside className="sidebar glass">
          {backend.kind === "demo" ? <p className="banner">Demo · fictional data</p> : null}
          <label className="field">
            Space
            <select value={spaceId ?? ""} onChange={(event) => { setSpaceId(event.target.value); setPageId(null); }}>
              {spaces.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <nav>
            {(["pages", "reviews", "tokens", "audit", "guidelines", "admin"] as View[]).map((item) => (
              <button key={item} className="navbtn" aria-current={view === item ? "page" : undefined} onClick={() => setView(item)}>
                {labelFor(item)}
              </button>
            ))}
          </nav>
          <div className={view === "pages" || view === "history" ? "tree" : "tree tree-secondary"}>
            <Tree nodes={tree} parentId={null} pageId={pageId} onOpen={(id) => { setPageId(id); setView("pages"); }} />
          </div>
        </aside>
        <main className="main">
          {view !== "pages" ? <p className="page-kicker">{labelFor(view)}</p> : null}
          {error ? <p className="pill pill-bad">{error}</p> : null}
          {backend.kind === "demo" && backend.simulatePush && view === "pages" ? (
            <DemoPush backend={backend} onDone={() => void refresh()} onReview={() => setView("reviews")} />
          ) : null}
          {view === "pages" ? (
            <PageView backend={backend} pageId={pageId} demoSrcDoc={demoSrcDoc} onHistory={() => setView("history")} />
          ) : null}
          {view === "history" && pageId ? <HistoryView backend={backend} pageId={pageId} canRollback={space?.role === "reviewer" || space?.role === "admin" || user.isAdmin} onChanged={() => void reloadTree()} /> : null}
          {view === "reviews" ? <ReviewsView backend={backend} userId={user.id} demoSrcDoc={demoSrcDoc} onChanged={() => void reloadTree()} /> : null}
          {view === "tokens" ? <TokensView backend={backend} spaceId={spaceId} /> : null}
          {view === "audit" ? <AuditView backend={backend} /> : null}
          {view === "guidelines" ? <GuidelinesView backend={backend} /> : null}
          {view === "admin" ? <AdminView backend={backend} spaceId={spaceId} isAdmin={user.isAdmin || space?.role === "admin"} /> : null}
        </main>
      </div>
    </>
  );
}

function manifestAllowsExternal(manifest: string | undefined): boolean {
  if (!manifest) return false;
  try {
    const parsed = JSON.parse(manifest) as { capabilities?: string[] };
    return Array.isArray(parsed.capabilities) && parsed.capabilities.includes("nav.external");
  } catch {
    return false;
  }
}

function labelFor(view: View): string {
  return { pages: "Pages", reviews: "Review", tokens: "Connect", audit: "Audit", guidelines: "Guidelines", admin: "Admin", history: "History" }[view];
}

function Tree({
  nodes,
  parentId,
  pageId,
  onOpen,
}: {
  nodes: PageNode[];
  parentId: string | null;
  pageId: string | null;
  onOpen: (id: string) => void;
}) {
  const children = nodes.filter((node) => node.parentId === parentId);
  if (children.length === 0) return parentId === null ? <p className="muted">No pages yet. Push one over MCP.</p> : null;
  return (
    <ul>
      {children.map((node) => (
        <li key={node.id}>
          <button className="tree-link" aria-current={pageId === node.id ? "page" : undefined} onClick={() => onOpen(node.id)}>
            {node.title}
            {!node.currentVersionId ? " · unpublished" : ""}
          </button>
          <Tree nodes={nodes} parentId={node.id} pageId={pageId} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function PageView({
  backend,
  pageId,
  demoSrcDoc,
  onHistory,
}: {
  backend: AppBackend;
  pageId: string | null;
  demoSrcDoc?: (versionId: string) => string | null;
  onHistory: () => void;
}) {
  const [title, setTitle] = useState("");
  const [versionId, setVersionId] = useState<string | null>(null);
  const [allowExternal, setAllowExternal] = useState(false);
  useEffect(() => {
    if (!pageId) {
      setTitle("");
      setVersionId(null);
      setAllowExternal(false);
      return;
    }
    void backend.page(pageId).then((data) => {
      setTitle(data.page.title);
      setVersionId(data.page.currentVersionId);
      setAllowExternal(manifestAllowsExternal(data.version?.manifest));
    });
  }, [backend, pageId]);
  if (!pageId) {
    return (
      <section className="panel">
        <h2 className="section-title">Choose a page</h2>
        <p>Open a page from the list. Live pages run only inside the sandbox.</p>
      </section>
    );
  }
  const frameDoc = versionId && demoSrcDoc ? demoSrcDoc(versionId) ?? undefined : undefined;
  return (
    <section>
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="btn" onClick={onHistory}>History</button>
        <span className="pill">{versionId ? "Published" : "Not published"}</span>
      </div>
      {versionId ? (
        <SandboxFrame backend={backend} versionId={versionId} pageId={pageId} title={title} frameDoc={frameDoc} allowExternal={allowExternal} />
      ) : (
        <p>This page has no approved version yet.</p>
      )}
    </section>
  );
}

function HistoryView({ backend, pageId, canRollback, onChanged }: { backend: AppBackend; pageId: string; canRollback: boolean; onChanged: () => void }) {
  const [versions, setVersions] = useState<Array<{ id: string; status: string; createdAt: string; pusherName: string; rejectReason: string | null }>>([]);
  const [current, setCurrent] = useState<string | null>(null);
  async function load() {
    const data = await backend.history(pageId);
    setVersions(data.versions);
    setCurrent(data.currentVersionId);
  }
  useEffect(() => { void load(); }, [pageId]);
  return (
    <section className="panel">
      <h2 className="section-title">History</h2>
      <p className="muted">Rollback to a previously approved version is limited to reviewers and admins. It does not need a second approval, because that version already passed review.</p>
      {versions.map((version) => (
        <article key={version.id} className="panel">
          <div className="row">
            <strong className="mono">{version.id}</strong>
            <span className={`pill ${version.status === "approved" ? "pill-ok" : version.status === "rejected" ? "pill-bad" : "pill-warn"}`}>{version.status}</span>
            {current === version.id ? <span className="pill">Live</span> : null}
          </div>
          <p className="muted">{version.pusherName} · {version.createdAt}</p>
          {version.rejectReason ? <p>{version.rejectReason}</p> : null}
          {canRollback && version.status === "approved" && current !== version.id ? (
            <button className="btn" onClick={() => void backend.rollback(pageId, version.id).then(() => { void load(); onChanged(); })}>Roll back to this version</button>
          ) : null}
        </article>
      ))}
    </section>
  );
}

function ReviewsView({
  backend,
  userId,
  demoSrcDoc,
  onChanged,
}: {
  backend: AppBackend;
  userId: string;
  demoSrcDoc?: (versionId: string) => string | null;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<Awaited<ReturnType<AppBackend["reviews"]>>>([]);
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [reason, setReason] = useState("");
  const [ack, setAck] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  async function load() {
    setItems(await backend.reviews());
  }
  useEffect(() => { void load(); }, []);
  const diff = useMemo(() => (detail ? diffLines(detail.previousSource, detail.source) : []), [detail]);
  if (detail) {
    const own = detail.pushedBy === userId;
    const frameDoc = demoSrcDoc ? demoSrcDoc(detail.id) ?? undefined : undefined;
    const stale = Boolean(detail.stale);
    return (
      <section>
        <button className="btn" onClick={() => setDetail(null)}>Back to queue</button>
        <div className="review-grid">
          <SandboxFrame
            backend={backend}
            versionId={detail.id}
            title={detail.title}
            frameDoc={frameDoc}
            allowExternal={manifestAllowsExternal(detail.manifest)}
          />
          <div className="panel">
            <h2 className="section-title">{detail.title}</h2>
            <p>Pushed by {detail.pusherName}</p>
            {stale ? (
              <p className="pill pill-warn">This version is stale. The live page changed after it was pushed. Approving it is refused.</p>
            ) : null}
            {reviewError ? <p className="pill pill-bad">{reviewError}</p> : null}
            {detail.capabilityIncrease.length > 0 ? (
              <div className="cap-card">
                <strong>Capability increase</strong>
                <p>{detail.capabilityIncrease.join(", ")}</p>
                <label className="pw-check">
                  <input type="checkbox" checked={ack} onChange={(event) => setAck(event.target.checked)} /> I reviewed the new capabilities
                </label>
              </div>
            ) : null}
            <h3>Checks</h3>
            {detail.checkResults.violations.length === 0 ? <p className="pill pill-ok">Static checks passed</p> : detail.checkResults.violations.map((item) => (
              <p key={item.ruleId + item.line}>{item.ruleId} · line {item.line}: {item.message}</p>
            ))}
            <h3>Source diff</h3>
            <div className="diff">
              {diff.map((line, index) => (
                <div key={index} className={line.op === "+" ? "add" : line.op === "-" ? "del" : ""}>{line.op} {line.text}</div>
              ))}
            </div>
            {own ? <p className="pill pill-warn">You cannot approve your own push.</p> : (
              <div className="review-actions glass">
                <button className="btn btn-primary" disabled={stale || (detail.capabilityIncrease.length > 0 && !ack)} onClick={() => void backend.approve(detail.id).then(() => { setDetail(null); void load(); onChanged(); }).catch((err: Error) => setReviewError(err.message))}>Approve</button>
                <input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Rejection reason" aria-label="Rejection reason" />
                <button className="btn btn-danger" onClick={() => void backend.reject(detail.id, reason).then(() => { setDetail(null); void load(); onChanged(); })}>Reject</button>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="panel">
      <h2 className="section-title">Review queue</h2>
      {items.length === 0 ? <p>Nothing waiting.</p> : items.map((item) => (
        <article key={item.id} className="row">
          <strong>{item.title}</strong>
          <span className="muted">{item.pusherName}</span>
          <button className="btn" onClick={() => void backend.review(item.id).then((next) => { setAck(false); setReason(""); setReviewError(null); setDetail(next); })}>Open review</button>
        </article>
      ))}
    </section>
  );
}

function TokensView({ backend, spaceId }: { backend: AppBackend; spaceId: string | null }) {
  const [tokens, setTokens] = useState<Awaited<ReturnType<AppBackend["tokens"]>>>([]);
  const [minted, setMinted] = useState<string | null>(null);
  async function load() { setTokens(await backend.tokens()); }
  useEffect(() => { void load(); }, []);
  return (
    <section className="panel">
      <h2 className="section-title">MCP tokens</h2>
      <p>Tokens can validate and push pages. They cannot approve, read page data, change permissions, or delete. The secret is shown once and stored hashed.</p>
      <button className="btn btn-primary" disabled={!spaceId || backend.kind === "demo"} onClick={() => spaceId && void backend.mintToken(spaceId, "AI client").then((result) => { setMinted(result.token); void load(); })}>
        Mint token
      </button>
      {backend.kind === "demo" ? <p className="muted">The demo simulates MCP pushes above. It does not mint real tokens.</p> : null}
      {minted ? <p className="mono">{minted}</p> : null}
      {tokens.map((token) => (
        <div key={token.id} className="row">
          <span>{token.name}</span>
          <span className="mono">{token.id}</span>
          {!token.revokedAt ? <button className="btn" onClick={() => void backend.revokeToken(token.id).then(load)}>Revoke</button> : <span className="pill">Revoked</span>}
        </div>
      ))}
    </section>
  );
}

function AuditView({ backend }: { backend: AppBackend }) {
  const [events, setEvents] = useState<Array<Record<string, unknown>>>([]);
  useEffect(() => { void backend.audit().then(setEvents); }, [backend]);
  return (
    <section className="panel">
      <h2 className="section-title">Audit log</h2>
      {events.map((event, index) => (
        <p key={index} className="mono">{String(event.at)} · {String(event.action)} · {String(event.detail)}</p>
      ))}
    </section>
  );
}

function GuidelinesView({ backend }: { backend: AppBackend }) {
  const [doc, setDoc] = useState("");
  useEffect(() => { void backend.guidelines().then((data) => setDoc(data.document)); }, [backend]);
  return (
    <section className="panel">
      <pre className="guidelines-doc">{doc}</pre>
    </section>
  );
}

function AdminView({ backend, spaceId, isAdmin }: { backend: AppBackend; spaceId: string | null; isAdmin: boolean }) {
  const [members, setMembers] = useState<Array<{ id: string; displayName: string; role: string }>>([]);
  const [users, setUsers] = useState<Array<{ id: string; displayName: string }>>([]);
  const [name, setName] = useState("");
  useEffect(() => {
    if (!spaceId) return;
    void backend.members(spaceId).then(setMembers);
    if (isAdmin) void backend.users().then(setUsers).catch(() => setUsers([]));
  }, [spaceId, isAdmin]);
  if (!isAdmin) return <p>Admin only.</p>;
  return (
    <section className="panel">
      <h2 className="section-title">Admin</h2>
      <label className="field">New space<input value={name} onChange={(event) => setName(event.target.value)} /></label>
      <button className="btn" onClick={() => void backend.createSpace(name)}>Create space</button>
      <h3>Members</h3>
      {members.map((member) => <p key={member.id}>{member.displayName} · {member.role}</p>)}
      {users.map((user) => (
        <div key={user.id} className="row">
          <span>{user.displayName}</span>
          <button className="btn" onClick={() => spaceId && void backend.setMember(spaceId, user.id, "reviewer").then(() => backend.members(spaceId).then(setMembers))}>Make reviewer</button>
        </div>
      ))}
    </section>
  );
}

function DemoPush({ backend, onDone, onReview }: { backend: AppBackend; onDone: () => void; onReview: () => void }) {
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="try-strip glass">
      <strong>Try the review loop</strong>
      <p>These buttons run the real static checks on built-in sample source. The demo never executes visitor-supplied code.</p>
      <div className="row">
        <button className="btn btn-primary" onClick={() => void backend.simulatePush?.("pass").then((result) => { setMessage(result.message); onDone(); })}>Simulate passing push</button>
        <button className="btn" onClick={() => void backend.simulatePush?.("fail").then((result) => setMessage(result.message))}>Simulate failing push</button>
        <button className="btn" onClick={onReview}>Open review queue</button>
      </div>
      {message ? <pre className="diff">{message}</pre> : null}
    </section>
  );
}
