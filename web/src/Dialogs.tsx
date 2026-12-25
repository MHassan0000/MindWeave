import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  X,
  ArrowRight,
  Mail,
  Layers,
  Plus,
  Upload,
  Trash2,
  Download,
  FolderOpen,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  api,
  download,
  parseMap,
  starter,
  type User,
  type MapData,
  type Summary,
} from "./data";
import { LibraryReviews } from "./LibraryReviews";
import { LibrarySearch } from "./LibrarySearch";

export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon" aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}

function PasswordField({ isNew }: { isNew: boolean }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const action = visible ? "Hide password" : "Show password";
  return (
    <div className="authPassword">
      <label htmlFor={id}>Password</label>
      <div className="authPasswordControl">
        <input
          id={id}
          type={visible ? "text" : "password"}
          name="password"
          required
          minLength={isNew ? 12 : 1}
          maxLength={128}
          autoComplete={isNew ? "new-password" : "current-password"}
          aria-describedby={isNew ? id + "-hint" : undefined}
        />
        <button
          type="button"
          aria-label={action}
          aria-controls={id}
          title={action}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      {isNew && <small id={id + "-hint"}>Use at least 12 characters.</small>}
    </div>
  );
}

export function Auth({
  initial,
  token,
  close,
  login,
}: {
  initial: string;
  token: string;
  close: () => void;
  login: (u: User) => void;
}) {
  const [mode, modeSet] = useState(initial),
    [busy, setBusy] = useState(false),
    [email, setEmail] = useState(""),
    [message, msg] = useState(""),
    [error, err] = useState("");
  const titles: Record<string, string> = {
    login: "Welcome back",
    register: "Create an account",
    forgot: "Recover your account",
    resend: "Resend verification",
    verify: "Verify your email",
    reset: "Choose a new password",
  };
  function change(m: string) {
    if (busy) return;
    modeSet(m);
    msg("");
    err("");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    err("");
    msg("");
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    const route =
      (
        {
          forgot: "forgot-password",
          resend: "resend-verification",
          reset: "reset-password",
        } as Record<string, string>
      )[mode] || mode;
    try {
      const r = await api<{ user?: User; message: string }>(
        "/auth/" + route,
        "POST",
        mode === "verify" || mode === "reset" ? { ...fields, token } : fields,
      );
      if (r.user) {
        login(r.user);
        return;
      }
      modeSet("login");
      msg(r.message);
    } catch (e) {
      const failure = e as Error & { code?: string };
      if (
        mode === "register" &&
        failure.code === "verification_delivery_failed"
      )
        modeSet("resend");
      err(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={titles[mode]}
      close={() => {
        if (!busy) close();
      }}
    >
      <p className="muted">
        {mode === "login"
          ? "Sign in to open your private workspaces."
          : mode === "register"
            ? "Keep your maps in a private library across devices."
            : mode === "verify"
              ? "Confirm this address to activate your account."
              : mode === "reset"
                ? "Choose a new password for your MindWeave account."
                : "Use the email address associated with your account."}
      </p>
      <form onSubmit={submit} onInput={() => err("")}>
        {mode === "register" && (
          <label>
            Your name
            <input name="name" required maxLength={80} autoComplete="name" />
          </label>
        )}
        {!["verify", "reset"].includes(mode) && (
          <label>
            Email address
            <input
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {["login", "register", "reset"].includes(mode) && (
          <PasswordField key={mode} isNew={mode !== "login"} />
        )}
        {message && <p role="status">{message}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary wide" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : mode === "register"
                ? "Create account"
                : mode === "verify"
                  ? "Verify email"
                  : mode === "reset"
                    ? "Save password"
                    : "Send email"}
          <ArrowRight />
        </button>
      </form>
      <div className="authlinks">
        {mode === "login" ? (
          <>
            <button onClick={() => change("register")}>Create account</button>
            <button onClick={() => change("forgot")}>Forgot password?</button>
            <button onClick={() => change("resend")}>
              <Mail /> Resend verification
            </button>
          </>
        ) : (
          <button onClick={() => change("login")}>Back to sign in</button>
        )}
      </div>
    </Dialog>
  );
}

export function Library({
  user,
  initialQuery,
  open,
}: {
  user: User;
  initialQuery: string;
  open: (m: MapData) => void;
}) {
  const [rows, setRows] = useState<Summary[]>([]),
    [loaded, setLoaded] = useState(false),
    [name, setName] = useState(""),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false),
    [preview, setPreview] = useState<MapData | null>(null);
  const [previousMap] = useState(() => {
    try {
      return window.localStorage.getItem("mindweave.workspace.v1");
    } catch {
      return null;
    }
  });
  const file = useRef<HTMLInputElement>(null);
  function refresh() {
    return api<Summary[]>("/workspaces")
      .then(setRows)
      .finally(() => setLoaded(true));
  }
  useEffect(() => {
    refresh().catch((e) => error(e.message));
  }, []);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    error("");
    try {
      await fn();
    } catch (e) {
      error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function importMap() {
    if (preview)
      open(await api<MapData>("/workspaces/import", "POST", preview));
  }
  return (
    <section className="libraryPage">
      <header className="libraryTitle">
        <div>
          <h1>Your workspaces</h1>
          <p>{user.email}</p>
        </div>
        {loaded && (
          <span className="libraryTotal">
            <FolderOpen />
            {rows.length} {rows.length === 1 ? "workspace" : "workspaces"}
          </span>
        )}
      </header>
      {loaded && <LibraryReviews key={rows.map((r) => r.id).join(",")} />}
      <LibrarySearch initialQuery={initialQuery} />
      <fieldset disabled={busy}>
        <div className="libraryRows">
          {rows.map((r) => (
            <div key={r.id}>
              <button
                onClick={() =>
                  run(async () =>
                    open(await api<MapData>("/workspaces/" + r.id)),
                  )
                }
              >
                <span className="courseIcon">
                  <FolderOpen />
                  {r.noteCount} {r.noteCount === 1 ? "note" : "notes"}
                </span>
                <span>
                  <strong>{r.name}</strong>
                  <small>
                    Updated{" "}
                    <time dateTime={r.updatedAt}>
                      {new Date(r.updatedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </time>
                  </small>
                </span>
              </button>
              <button
                className="icon danger"
                aria-label={"Delete " + r.name}
                onClick={() => {
                  if (
                    confirm(
                      "Delete " +
                        r.name +
                        " and its " +
                        r.noteCount +
                        " notes?",
                    )
                  )
                    run(async () => {
                      await api("/workspaces/" + r.id, "DELETE", {
                        revision: r.revision,
                      });
                      await refresh();
                    });
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {!rows.length && (
            <p>
              {loaded
                ? "Your library is empty. Create a workspace or import a map below."
                : "Loading your library…"}
            </p>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () =>
              open(await api<MapData>("/workspaces", "POST", { name })),
            );
          }}
        >
          <label>
            New workspace
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
              placeholder="e.g. Cognitive science"
            />
          </label>
          <button className="primary">
            <Plus /> Create workspace
          </button>
        </form>
        <div className="libactions">
          <button onClick={() => setPreview(starter())}>
            <Layers />
            Use starter map
          </button>
          {previousMap && (
            <button
              onClick={() => run(async () => setPreview(parseMap(previousMap)))}
            >
              <Upload />
              Import previous workspace
            </button>
          )}
          <button onClick={() => file.current?.click()}>
            <Upload />
            Import JSON
          </button>
        </div>
        <input
          hidden
          ref={file}
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f)
              run(async () => {
                if (f.size > 4 * 1024 * 1024)
                  throw Error("Choose a file smaller than 4 MiB.");
                setPreview(parseMap(await f.text()));
              });
          }}
        />
        {preview && (
          <section className="preview">
            <strong>{preview.name}</strong>
            <p>
              {preview.notes.length} notes and {preview.connections.length}{" "}
              connections will be imported into your library.
            </p>
            <button className="primary" onClick={() => run(importMap)}>
              Confirm import
            </button>
            <button onClick={() => setPreview(null)}>Cancel</button>
          </section>
        )}
      </fieldset>
      {err && (
        <p role="alert" className="error">
          {err}
        </p>
      )}
    </section>
  );
}
export function ExportDraft({ map }: { map: MapData }) {
  return (
    <button onClick={() => download(map)}>
      <Download />
      Download draft
    </button>
  );
}
