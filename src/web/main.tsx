import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type Item = {
  id: string;
  title: string;
  provider: string;
  authors: string[];
  publicationDate?: string;
  doi?: string;
  originalUrl?: string;
  accessType: string;
};

type WorkspaceSource = { contentItemId: string; contentItem: Item };

type SavedSource = { workspace: Workspace; source: WorkspaceSource };

type Workspace = {
  id: string;
  title: string;
  description: string;
  notes: string;
  updatedAt: string;
  sources?: WorkspaceSource[];
};

type Usage = {
  demo: boolean;
  balanceUnits: number;
  searchRequests: number;
  realPayments: boolean;
};

function App() {
  const [token, setToken] = useState(localStorage.getItem("rr-token") ?? "");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Item[]>([]);
  const [status, setStatus] = useState(
    "Connect with your ReadRoute token to search and save workspaces.",
  );
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [savedSources, setSavedSources] = useState<SavedSource[]>([]);
  const [selected, setSelected] = useState<Workspace | null>(null);
  const [pendingResult, setPendingResult] = useState<Item | null>(null);
  const [saveWorkspaceId, setSaveWorkspaceId] = useState("");
  const [newWorkspaceTitle, setNewWorkspaceTitle] = useState("");
  const [saveDialogError, setSaveDialogError] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<
    "discover" | "workspaces" | "saved" | "assistant" | "usage"
  >("discover");
  const [usage, setUsage] = useState<Usage | null>(null);

  async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(`/api/v1${path}`, {
      ...options,
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new Error(data.error ?? `Request failed (${response.status})`);
    return data as T;
  }

  async function loadWorkspaces() {
    try {
      const data = await api<Workspace[]>("/workspaces");
      setWorkspaces(data);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not load workspaces.",
      );
    }
  }

  async function openWorkspace(workspace: Workspace) {
    try {
      const data = await api<Workspace>(
        `/workspaces/${encodeURIComponent(workspace.id)}`,
      );
      setSelected(data);
      setNotes(data.notes ?? "");
      setView("workspaces");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not open workspace.",
      );
    }
  }

  useEffect(() => {
    if (!token) return;
    void loadWorkspaces();
    const workspaceId = new URLSearchParams(location.search).get("workspace");
    if (workspaceId)
      void openWorkspace({
        id: workspaceId,
        title: "",
        description: "",
        notes: "",
        updatedAt: "",
      });
    // Load when a token is connected or replaced; mutations refresh explicitly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (q.trim().length < 2) {
      setStatus("Enter at least two characters to search.");
      return;
    }
    setBusy(true);
    setResults([]);
    try {
      const data = await api<{
        results: Item[];
        providerStatus: { provider: string; ok: boolean; message?: string }[];
      }>("/search", {
        method: "POST",
        body: JSON.stringify({ query: q.trim(), limit: 15 }),
      });
      setResults(data.results);
      setStatus(
        data.providerStatus
          .map(
            (item) =>
              `${item.provider}: ${item.ok ? "available" : (item.message ?? "unavailable")}`,
          )
          .join(" · ") || "No provider status returned.",
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createWorkspace() {
    setBusy(true);
    try {
      const workspace = await api<Workspace>("/workspaces", {
        method: "POST",
        body: JSON.stringify({
          title: q.trim() ? `Research: ${q.trim()}` : "New research workspace",
          description: "Created from ReadRoute discovery.",
        }),
      });
      await loadWorkspaces();
      await openWorkspace(workspace);
      setStatus(
        "Workspace created. Save metadata records here as you discover them.",
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not create workspace.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function chooseSaveDestination(item: Item) {
    if (!token) {
      setStatus("Connect with your ReadRoute token before saving a source.");
      return;
    }
    await loadWorkspaces();
    setPendingResult(item);
    setSaveWorkspaceId("");
    setNewWorkspaceTitle(q.trim() ? `Research: ${q.trim()}` : "");
    setSaveDialogError("");
  }

  async function saveResult() {
    if (!pendingResult) return;
    let createdTarget: Workspace | undefined;
    setBusy(true);
    try {
      let target = workspaces.find(
        (workspace) => workspace.id === saveWorkspaceId,
      );
      if (saveWorkspaceId === "new") {
        const title = newWorkspaceTitle.trim();
        if (!title) throw new Error("Enter a name for the new workspace.");
        createdTarget = await api<Workspace>("/workspaces", {
          method: "POST",
          body: JSON.stringify({
            title,
            description: "Created from ReadRoute discovery.",
          }),
        });
        target = createdTarget;
      }
      if (!target) throw new Error("Choose a workspace to save this source.");
      await api(`/workspaces/${encodeURIComponent(target.id)}/sources`, {
        method: "POST",
        body: JSON.stringify({
          provider: pendingResult.provider,
          contentId: pendingResult.id,
        }),
      });
      setPendingResult(null);
      setSaveDialogError("");
      await loadWorkspaces();
      await openWorkspace(target);
      setStatus(
        `Saved to “${target.title}”. The workspace keeps provider metadata and its original source link.`,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not save this source.";
      setSaveDialogError(message);
      setStatus(message);
      if (createdTarget) {
        await loadWorkspaces();
        setSaveWorkspaceId(createdTarget.id);
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveNotes() {
    if (!selected) return;
    setBusy(true);
    try {
      const updated = await api<Workspace>(
        `/workspaces/${encodeURIComponent(selected.id)}`,
        { method: "PATCH", body: JSON.stringify({ notes }) },
      );
      setSelected({ ...selected, ...updated });
      setStatus("Notes saved.");
      await loadWorkspaces();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not save notes.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function showUsage() {
    setView("usage");
    setSelected(null);
    try {
      setUsage(await api<Usage>("/usage"));
      setStatus("Usage reflects measured requests and demo credits.");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not load usage.",
      );
    }
  }

  async function showSavedSources() {
    setView("saved");
    setSelected(null);
    setBusy(true);
    try {
      const list = await api<Workspace[]>("/workspaces");
      setWorkspaces(list);
      const details = await Promise.all(
        list.map((workspace) =>
          api<Workspace>(`/workspaces/${encodeURIComponent(workspace.id)}`),
        ),
      );
      setSavedSources(
        details.flatMap((workspace) =>
          (workspace.sources ?? []).map((source) => ({ workspace, source })),
        ),
      );
      setStatus("Saved metadata records are grouped by their workspace.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Could not load saved sources.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteWorkspace(workspace: Workspace) {
    const confirmed = window.confirm(
      `Delete “${workspace.title}” and its saved source links? This cannot be undone.`,
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      await api(`/workspaces/${encodeURIComponent(workspace.id)}`, {
        method: "DELETE",
      });
      setWorkspaces((current) =>
        current.filter((item) => item.id !== workspace.id),
      );
      setSavedSources((current) =>
        current.filter((item) => item.workspace.id !== workspace.id),
      );
      setSelected(null);
      setNotes("");
      setStatus(`Deleted workspace “${workspace.title}”.`);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Could not delete workspace.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyMcpUrl() {
    const url = `${location.origin}/mcp`;
    try {
      await navigator.clipboard.writeText(url);
      setStatus(
        "MCP URL copied. Use your ReadRoute token as a bearer API key.",
      );
    } catch {
      setStatus(`Copy this MCP URL: ${url}`);
    }
  }

  function connect() {
    const value = token.trim();
    if (!value) {
      setStatus("Enter a ReadRoute token to connect.");
      return;
    }

    localStorage.setItem("rr-token", value);
    setToken(value);
    setStatus("Token saved in this browser.");
  }

  function logout() {
    localStorage.removeItem("rr-token");
    setToken("");
    setResults([]);
    setWorkspaces([]);
    setSavedSources([]);
    setSelected(null);
    setNotes("");
    setUsage(null);
    setStatus("Logged out. Your ReadRoute token remains active until revoked.");
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo">R</span>
          <span>
            ReadRoute<small>Knowledge workspace</small>
          </span>
        </div>
        <nav aria-label="Main navigation">
          <button
            className={view === "discover" ? "active" : ""}
            onClick={() => {
              setView("discover");
              setSelected(null);
            }}
          >
            ⌕ &nbsp; Discover
          </button>
          <button
            className={view === "workspaces" ? "active" : ""}
            onClick={() => {
              setView("workspaces");
              setSelected(null);
              void loadWorkspaces();
            }}
          >
            ▤ &nbsp; Research workspaces
          </button>
          <button
            className={view === "saved" ? "active" : ""}
            onClick={() => void showSavedSources()}
          >
            ◇ &nbsp; Saved sources
          </button>
          <button
            className={view === "usage" ? "active" : ""}
            onClick={() => void showUsage()}
          >
            ◷ &nbsp; Usage &amp; credits
          </button>
          <button
            className={view === "assistant" ? "active" : ""}
            onClick={() => {
              setView("assistant");
              setSelected(null);
              setStatus(
                "Use the MCP endpoint with your ReadRoute bearer token.",
              );
            }}
          >
            ⌘ &nbsp; Connect an assistant
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="avatar">RR</div>
          <div>
            <b>Demo account</b>
            <small>Demo credits · no payments</small>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <span className="eyebrow">RESEARCH, CONNECTED</span>
            <h1>
              {view === "discover"
                ? "Discover knowledge"
                : view === "usage"
                  ? "Usage & credits"
                  : view === "saved"
                    ? "Saved sources"
                    : view === "assistant"
                      ? "Connect an assistant"
                      : "Research workspaces"}
            </h1>
            <p>
              Search scholarly records across trusted open metadata providers.
            </p>
          </div>
          <div className="status-pill">
            <i /> Metadata mode
          </div>
        </header>
        <section className="connect">
          <div>
            <strong>Connect your workspace</strong>
            <p>
              Use a scoped ReadRoute access token to search and save research.
            </p>
          </div>
          <input
            aria-label="ReadRoute token"
            type="password"
            placeholder="ReadRoute access token"
            value={token}
            onChange={(event) => setToken(event.target.value)}
          />
          <button className="secondary" onClick={connect}>
            Connect
          </button>
          <button className="secondary" onClick={logout} disabled={!token}>
            Log out
          </button>
        </section>
        {view === "discover" && (
          <>
            <form className="search" onSubmit={search}>
              <span aria-hidden="true">⌕</span>
              <input
                aria-label="Search scholarly records"
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Search topics, papers, authors, or DOI…"
              />
              <button disabled={busy || !token}>
                {busy ? "Working…" : "Search sources  →"}
              </button>
            </form>
            <div className="filter-row">
              <span>Search across</span>
              <span className="chip">OpenAlex</span>
              <span className="chip">Crossref</span>
              <span className="chip muted">Unpaywall · DOI lookup</span>
              <button
                className="link"
                onClick={() => void createWorkspace()}
                disabled={!token || busy}
              >
                ＋ New workspace
              </button>
            </div>
          </>
        )}
        <div className="message" role="status" aria-live="polite">
          {status}
        </div>
        {view === "usage" ? (
          <section className="usage-card">
            <h2>Account usage</h2>
            {usage ? (
              <>
                <p>{usage.searchRequests} measured search requests</p>
                <p>{usage.balanceUnits} demo credit units</p>
                <small>
                  Demo credits have no monetary value. Real payments:{" "}
                  {usage.realPayments ? "enabled" : "disabled"}.
                </small>
              </>
            ) : (
              <p>Connect your token to load measured usage.</p>
            )}
          </section>
        ) : view === "assistant" ? (
          <section className="assistant-card">
            <span className="eyebrow">STREAMABLE HTTP</span>
            <h2>Connect an MCP client</h2>
            <p>
              ReadRoute exposes its research tools at this endpoint.
              Authenticate each request with your ReadRoute API key as a bearer
              token.
            </p>
            <div className="endpoint-row">
              <code>{location.origin}/mcp</code>
              <button className="save" onClick={() => void copyMcpUrl()}>
                Copy URL
              </button>
            </div>
            <div className="assistant-options">
              <article>
                <h3>Claude Code on this computer</h3>
                <p>
                  Use the localhost URL directly while ReadRoute is running. Add
                  it as an HTTP MCP server and provide your key in the
                  Authorization header as <code>Bearer rr_…</code>.
                </p>
              </article>
              <article>
                <h3>Claude.ai online</h3>
                <p>
                  Claude’s cloud needs a public HTTPS URL. Use a tunnel such as
                  ngrok or deploy ReadRoute, then choose API key and
                  Authorization: Bearer in the connector settings.
                </p>
              </article>
            </div>
            <p className="assistant-help">
              The connector must be able to reach the URL. Do not share your API
              key; revoke it from the account API if it is exposed.
            </p>
          </section>
        ) : (
          <div className="layout">
            {view === "discover" ? (
              <section className="results">
                <div className="section-title">
                  <div>
                    <h2>Search results</h2>
                    <span>
                      {results.length} records · deterministic relevance
                    </span>
                  </div>
                </div>
                {results.map((item, index) => (
                  <article
                    className="result"
                    key={`${item.provider}:${item.id}`}
                  >
                    <div className="result-top">
                      <span className="index">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="provider">{item.provider}</span>
                      <span className="access">
                        {item.accessType === "OPEN_ACCESS"
                          ? "Open access indicated"
                          : "Metadata only"}
                      </span>
                    </div>
                    <h3>{item.title || "Untitled record"}</h3>
                    <p>
                      {item.authors?.slice(0, 4).join(", ") ||
                        "Author metadata unavailable"}
                      {item.publicationDate
                        ? ` · ${item.publicationDate.slice(0, 4)}`
                        : ""}
                    </p>
                    <div className="result-actions">
                      <span>
                        {item.doi ? `DOI ${item.doi}` : "Bibliographic record"}
                      </span>
                      {item.originalUrl && (
                        <a
                          href={item.originalUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          View provider source ↗
                        </a>
                      )}
                      <button
                        disabled={busy || !token}
                        onClick={() => void chooseSaveDestination(item)}
                      >
                        Save to workspace
                      </button>
                    </div>
                    <small className="rights-note">
                      Open access status is provider metadata; consult the
                      source terms before reuse. ReadRoute stores metadata and a
                      link only.
                    </small>
                  </article>
                ))}
                {!results.length && (
                  <div className="empty">
                    <div className="empty-icon">⌕</div>
                    <h3>Your next question starts here</h3>
                    <p>
                      Search an idea, phrase, or DOI. ReadRoute returns provider
                      metadata and original source links.
                    </p>
                  </div>
                )}
              </section>
            ) : view === "saved" ? (
              <section className="results">
                <div className="section-title">
                  <div>
                    <h2>All saved sources</h2>
                    <span>{savedSources.length} metadata records</span>
                  </div>
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => void showSavedSources()}
                  >
                    Refresh
                  </button>
                </div>
                {savedSources.map(({ workspace, source }) => (
                  <article
                    className="result saved-source"
                    key={`${workspace.id}:${source.contentItemId}`}
                  >
                    <div className="result-top">
                      <span className="provider">
                        {source.contentItem.provider}
                      </span>
                      <span className="access">In {workspace.title}</span>
                    </div>
                    <h3>{source.contentItem.title}</h3>
                    <p>
                      {source.contentItem.authors?.slice(0, 4).join(", ") ||
                        "Author metadata unavailable"}
                      {source.contentItem.doi
                        ? ` · DOI ${source.contentItem.doi}`
                        : ""}
                    </p>
                    {source.contentItem.originalUrl && (
                      <a
                        href={source.contentItem.originalUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View provider source ↗
                      </a>
                    )}
                    <button
                      className="source-workspace-link"
                      onClick={() => void openWorkspace(workspace)}
                    >
                      Open workspace
                    </button>
                  </article>
                ))}
                {!savedSources.length && !busy && (
                  <div className="empty compact-empty">
                    <h3>No sources saved yet</h3>
                    <p>Save a search result to a workspace to find it here.</p>
                  </div>
                )}
              </section>
            ) : (
              <section className="results">
                <div className="section-title">
                  <div>
                    <h2>{selected ? selected.title : "Your workspaces"}</h2>
                    <span>Research notes and attributed source records</span>
                  </div>
                  {selected && (
                    <button className="link" onClick={() => setSelected(null)}>
                      ← All workspaces
                    </button>
                  )}
                </div>
                {selected ? (
                  <>
                    <label className="field-label" htmlFor="research-notes">
                      Research notes <span>Caller supplied · editable</span>
                    </label>
                    <textarea
                      id="research-notes"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Add your research notes…"
                    />
                    <button
                      className="save"
                      disabled={busy}
                      onClick={() => void saveNotes()}
                    >
                      Save notes
                    </button>
                    <button
                      className="delete-workspace"
                      disabled={busy}
                      onClick={() => void deleteWorkspace(selected)}
                    >
                      Delete workspace
                    </button>
                    <h3 className="saved-heading">
                      Saved sources ({selected.sources?.length ?? 0})
                    </h3>
                    {selected.sources?.map((source) => (
                      <article
                        className="result saved-source"
                        key={source.contentItemId}
                      >
                        <span className="provider">
                          {source.contentItem.provider}
                        </span>
                        <h3>{source.contentItem.title}</h3>
                        <p>
                          {source.contentItem.doi
                            ? `DOI ${source.contentItem.doi}`
                            : "Provider metadata"}{" "}
                          ·{" "}
                          {source.contentItem.accessType === "OPEN_ACCESS"
                            ? "Open access indicated"
                            : "Metadata only"}
                        </p>
                        {source.contentItem.originalUrl && (
                          <a
                            href={source.contentItem.originalUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View provider source ↗
                          </a>
                        )}
                        <small className="rights-note">
                          Source rights and reuse terms are determined by the
                          provider.
                        </small>
                      </article>
                    ))}
                  </>
                ) : (
                  <>
                    {workspaces.map((workspace) => (
                      <button
                        className="workspace-item"
                        key={workspace.id}
                        onClick={() => void openWorkspace(workspace)}
                      >
                        <span className="workspace-icon">▤</span>
                        <span>
                          <b>{workspace.title}</b>
                          <small>
                            Updated{" "}
                            {new Date(workspace.updatedAt).toLocaleDateString()}
                          </small>
                        </span>
                        <span>›</span>
                      </button>
                    ))}
                    {!workspaces.length && (
                      <div className="workspace-empty">
                        Your saved workspaces will appear here. Click refresh or
                        create a workspace to begin.
                      </div>
                    )}
                    <button
                      className="create"
                      disabled={!token || busy}
                      onClick={() => void createWorkspace()}
                    >
                      ＋ Create research workspace
                    </button>
                  </>
                )}
              </section>
            )}
            <aside className="workspace-panel">
              <div className="panel-head">
                <div>
                  <span className="eyebrow">YOUR RESEARCH</span>
                  <h2>Workspaces</h2>
                </div>
                <button
                  className="icon-button"
                  aria-label="Refresh workspaces"
                  onClick={() => void loadWorkspaces()}
                >
                  ↻
                </button>
              </div>
              {workspaces.map((workspace) => (
                <button
                  className="workspace-item"
                  key={workspace.id}
                  onClick={() => void openWorkspace(workspace)}
                >
                  <span className="workspace-icon">▤</span>
                  <span>
                    <b>{workspace.title}</b>
                    <small>
                      Updated{" "}
                      {new Date(workspace.updatedAt).toLocaleDateString()}
                    </small>
                  </span>
                  <span>›</span>
                </button>
              ))}
              {!workspaces.length && (
                <div className="workspace-empty">
                  Your saved workspaces will appear here.
                  <button onClick={() => void loadWorkspaces()}>
                    Load workspaces
                  </button>
                </div>
              )}
              <button
                className="create"
                disabled={!token || busy}
                onClick={() => void createWorkspace()}
              >
                ＋ Create research workspace
              </button>
            </aside>
          </div>
        )}
        <footer>
          ReadRoute does not generate summaries. Provider content remains
          subject to its source terms. Unknown rights are metadata only.
        </footer>
      </main>
      {pendingResult && (
        <div className="modal-backdrop">
          <section
            className="save-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-dialog-title"
            onKeyDown={(event) => {
              if (event.key === "Escape" && !busy) setPendingResult(null);
            }}
          >
            <div className="dialog-heading">
              <span className="eyebrow">SAVE SOURCE</span>
              <button
                className="dialog-close"
                aria-label="Close save dialog"
                disabled={busy}
                onClick={() => setPendingResult(null)}
              >
                ×
              </button>
            </div>
            <h2 id="save-dialog-title">Choose a workspace</h2>
            <p className="dialog-record-title">{pendingResult.title}</p>
            <label className="field-label" htmlFor="save-workspace">
              Save this article to
            </label>
            <select
              id="save-workspace"
              autoFocus
              value={saveWorkspaceId}
              onChange={(event) => {
                setSaveWorkspaceId(event.target.value);
                setSaveDialogError("");
              }}
            >
              <option value="">Select a workspace…</option>
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.title}
                </option>
              ))}
              <option value="new">＋ Create a new workspace</option>
            </select>
            {saveWorkspaceId === "new" && (
              <label className="field-label" htmlFor="new-workspace-title">
                New workspace name
                <input
                  id="new-workspace-title"
                  maxLength={120}
                  value={newWorkspaceTitle}
                  onChange={(event) => setNewWorkspaceTitle(event.target.value)}
                  placeholder="For example, Climate policy review"
                />
              </label>
            )}
            {saveDialogError && (
              <p className="dialog-error" role="alert">
                {saveDialogError}
              </p>
            )}
            <div className="dialog-actions">
              <button
                className="secondary"
                disabled={busy}
                onClick={() => setPendingResult(null)}
              >
                Cancel
              </button>
              <button
                className="save"
                disabled={
                  busy ||
                  !saveWorkspaceId ||
                  (saveWorkspaceId === "new" && !newWorkspaceTitle.trim())
                }
                onClick={() => void saveResult()}
              >
                {busy ? "Saving…" : "Save article"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
