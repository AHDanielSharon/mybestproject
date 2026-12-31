import { useEffect, useState, useRef } from "react";
import { useActor, useInternetIdentity } from "@caffeineai/core-infrastructure";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Compass,
  House,
  Layers,
  MessageCircle,
  Plus,
  Search,
  UserRound,
  X,
  MapPin,
  Clapperboard,
  Menu,
  Orbit,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { createActor, type Comment } from "./backend";
import "./board.css";

const channel = "relay-v1";
const photos = [
  "lake",
  "1542838132-92c53300491e",
  "1481627834876-b7833e8f5570",
  "1501004318641-b39e6451bec6",
];
const topics = ["Environment", "Food", "Education", "Gardening"];
type Step = { label: string; by?: string; done?: boolean };
type Relay = {
  id: string;
  title: string;
  place: string;
  details: string;
  topic: number;
  owner: string;
  steps: Step[];
  notes: string[];
};
const examples = [
  [
    "Restore the lakeside trail",
    "Lake district",
    "Help reopen a community walking route. Pick one small job for Saturday’s cleanup.",
    "Map litter hotspots",
    "Bring reusable gloves",
    "Sort recyclables",
    "Coordinate collection",
  ],
  [
    "Rescue surplus market produce",
    "City market",
    "Move unsold produce to the community kitchen before closing time.",
    "Contact stallholders",
    "Collect crates",
    "Arrange pickup",
  ],
  [
    "Build a free street library",
    "Oak Street",
    "Turn a disused cabinet into a book exchange.",
    "Find a cabinet",
    "Paint a sign",
    "Donate books",
    "Catalogue titles",
  ],
  [
    "Grow a rooftop garden",
    "Community centre",
    "Start a shared herb garden for the neighbourhood.",
    "Collect pots",
    "Bring seedlings",
    "Plan watering shifts",
  ],
];
const valid = (v: unknown, n: number): v is string =>
  typeof v === "string" && !!v.trim() && v.length <= n;
function replay(events: Comment[], sample: boolean) {
  const list = new Map<string, Relay>();
  if (sample)
    examples.forEach(([title, place, details, ...labels], topic) => {
      const id = "example" + topic;
      list.set(id, {
        id,
        title,
        place,
        details,
        topic,
        owner: "example",
        notes: [],
        steps: labels.map((label, i) => ({
          label,
          by: i === 0 ? "example" : undefined,
          done: i === 0,
        })),
      });
    });
  for (const e of events) {
    try {
      const { author, text } = e;
      if (!valid(author, 100) || !valid(text, 3000)) continue;
      const { id, action, title, place, details, topic, labels, index, note } =
        JSON.parse(text);
      if (!valid(id, 60)) continue;
      const r = list.get(id);
      if (!r) {
        if (
          !sample &&
          action === "start" &&
          valid(title, 75) &&
          valid(place, 50) &&
          valid(details, 500) &&
          Number.isInteger(topic) &&
          photos[topic] &&
          Array.isArray(labels) &&
          labels.length > 0 &&
          labels.length <= 8 &&
          labels.every((v) => valid(v, 80))
        )
          list.set(id, {
            id,
            title,
            place,
            details,
            topic,
            owner: author,
            steps: labels.map((label) => ({ label })),
            notes: [],
          });
        continue;
      }
      if (action === "note" && valid(note, 300))
        r.notes.push(author.slice(0, 8) + " · " + note);
      if (!Number.isInteger(index)) continue;
      const step = r.steps[index];
      if (!step || step.done) continue;
      if (action === "take" && !step.by) step.by = author;
      if (step.by !== author) continue;
      if (action === "release") step.by = undefined;
      if (action === "finish") step.done = true;
    } catch {
      continue;
    }
  }
  return [...list.values()].reverse();
}
function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}
export default function Board() {
  const { actor } = useActor(createActor);
  const me = useInternetIdentity().identity!.getPrincipal().toString();
  const live = useQuery<Comment[]>({
    queryKey: [channel, me],
    enabled: !!actor,
    queryFn: () => actor!.getAllComments(channel),
    refetchInterval: 6000,
    retry: 1,
  });
  const key = channel + me;
  const [samples, setSamples] = useState<Comment[]>(() => read(key));
  const [saved, setSaved] = useState<string[]>(() => read(key + "saved"));
  const [menu, toggle] = useState(false);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [id, select] = useState(
    new URLSearchParams(location.search).get("relay") || "",
  );
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (location.search.includes("relay=")) dialog.current?.showModal();
  }, []);
  const real = replay(live.data || [], false);
  const all = [...real, ...replay(samples, true).reverse()];
  const current = all.find((r) => r.id === id);
  const sample = current?.owner === "example";
  const feature =
    real.find((r) => r.steps.some((s) => !s.by)) ??
    all.find((r) => r.id === "example0")!;
  const items = all.filter(
    (r) =>
      (filter === "All" ||
        (filter === "Saved" && saved.includes(r.id)) ||
        (filter === "My tasks" && r.steps.some((s) => s.by === me)) ||
        (filter === "Created" && r.owner === me) ||
        (filter === "Open" && r.steps.some((s) => !s.by))) &&
      [
        r.title,
        r.place,
        r.details,
        topics[r.topic],
        ...r.steps.map((s) => s.label),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  const hero = !search && filter === "All";
  function open(value: string) {
    select(value);
    dialog.current?.showModal();
  }
  async function send(action: string, data: object = {}) {
    if (busy) return false;
    setBusy(true);
    const event = { author: me, text: JSON.stringify({ action, id, ...data }) };
    try {
      if (sample) {
        const next = [...samples, event];
        localStorage.setItem(key, JSON.stringify(next));
        setSamples(next);
      } else {
        if (!actor) throw Error();
        await actor.addComment(channel, event);
        const result = await live.refetch();
        if (result.isError) {
          toast.warning("Sent. Refresh to check the result.");
        } else if (
          action === "take" &&
          replay(result.data || [], false).find((r) => r.id === id)?.steps[
            (data as { index: number }).index
          ]?.by !== me
        )
          toast.warning("Someone took this task first.");
      }
      return true;
    } catch {
      toast.error("Could not save. Check your connection and try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  function save(r: Relay) {
    const next = saved.includes(r.id)
      ? saved.filter((x) => x !== r.id)
      : [...saved, r.id];
    localStorage.setItem(key + "saved", JSON.stringify(next));
    setSaved(next);
  }
  const picture = (r: Relay) => "/relay/" + photos[r.topic] + ".jpg";
  return (
    <div className="relay">
      <aside className={menu ? "expanded" : ""}>
        <a className="word" href="/">
          <Orbit />
          Socionet
        </a>
        <button
          className="mobileMenu"
          aria-expanded={menu}
          onClick={() => toggle(!menu)}
        >
          {menu ? <X /> : <Menu />} Menu
        </button>
        <small>WORKSPACE</small>
        {["All", "My tasks", "Saved", "Created"].map((f, i) => {
          const Icon = [Compass, Check, Bookmark, Layers][i];
          return (
            <button
              key={f}
              className={filter === f ? "chosen" : ""}
              onClick={() => {
                setSearch("");
                setFilter(f);
                toggle(false);
              }}
            >
              <Icon />
              {i ? f : "Discover"}
            </button>
          );
        })}
        <small>NETWORK</small>
        {(
          [
            ["Feed", House],
            ["Explore", Search],
            ["Reels", Clapperboard],
            ["Messages", MessageCircle],
            ["Profile", UserRound],
          ] as const
        ).map(([name, Icon]) => (
          <a key={name} href={"/" + name.toLowerCase()}>
            <Icon />
            {name}
          </a>
        ))}
      </aside>
      <main>
        <header>
          <label>
            <Search />
            <input
              type="search"
              placeholder="Search tasks, places or skills"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <button className="primary" onClick={() => open("new")}>
            <Plus />
            Start a relay
          </button>
        </header>
        {live.isError && (
          <button onClick={() => live.refetch()}>
            Board offline · Retry connection
          </button>
        )}
        {hero && (
          <section>
            <img alt="" src={picture(feature)} />
            <div>
              <b>
                ✳　FEATURED RELAY　 /　{" "}
                {feature.owner === "example" ? "EXAMPLE" : "OPEN"}
              </b>
              <h1>{feature.title}</h1>
              <p>
                {feature.details.length > 125
                  ? feature.details.slice(0, 122) + "…"
                  : feature.details}
              </p>
              <button className="primary" onClick={() => open(feature.id)}>
                View relay <ArrowUpRight />
              </button>
            </div>
          </section>
        )}
        <article>
          <h2>
            {search
              ? "Search results"
              : filter === "All" || filter === "Open"
                ? "Community relays"
                : filter}
          </h2>
          <select
            aria-label="Show relays"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            {["All", "Open", "Saved", "My tasks", "Created"].map((f) => (
              <option key={f} value={f}>
                {f === "All" ? "All relays" : f === "Open" ? "Open tasks" : f}
              </option>
            ))}
          </select>
        </article>
        <div className="cards">
          {items
            .filter((r) => !hero || r !== feature)
            .map((r) => {
              const count = r.steps.filter((s) => s.done).length;
              return (
                <div className="project" key={r.id}>
                  <button onClick={() => open(r.id)}>
                    <img alt="" src={picture(r)} />
                    <b>{topics[r.topic]}</b>
                    <div>
                      <span>
                        <MapPin />
                        {r.place}
                        {r.owner === "example" ? " · Example" : ""}
                      </span>
                      <h3>{r.title}</h3>
                      <progress value={count} max={r.steps.length} />
                      <span>
                        {count} of {r.steps.length} done{" "}
                        <strong>
                          {r.steps.filter((s) => !s.by).length} open
                        </strong>
                      </span>
                    </div>
                  </button>
                  <button
                    className="save"
                    aria-label="Save relay"
                    aria-pressed={saved.includes(r.id)}
                    onClick={() => save(r)}
                  >
                    <Bookmark
                      fill={saved.includes(r.id) ? "currentColor" : "none"}
                    />
                  </button>
                </div>
              );
            })}
        </div>
        {!items.length && (
          <p>No matching relays. Try another search or start one.</p>
        )}
        <footer>
          {import.meta.env.VITE_USE_MOCK === "true"
            ? "Demo network · Unverified accounts"
            : "Internet Computer"}{" "}
          · Example activity stays on this device.
        </footer>
      </main>
      <dialog
        ref={dialog}
        onClose={() => {
          select("");
          if (location.search.includes("relay="))
            history.replaceState(null, "", "/");
        }}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <button
          className="close"
          aria-label="Close"
          disabled={busy}
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        {id === "new" ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              const get = (k: string) => String(d.get(k)).trim();
              const labels = get("tasks")
                .split("\n")
                .map((x) => x.trim())
                .filter(Boolean);
              if (
                !get("title") ||
                !get("place") ||
                !get("details") ||
                !labels.length ||
                labels.length > 8 ||
                labels.some((x) => x.length > 80)
              )
                return void toast.error(
                  "Complete all fields and add 1–8 tasks of up to 80 characters each.",
                );
              if (
                await send("start", {
                  id: crypto.randomUUID(),
                  title: get("title"),
                  details: get("details"),
                  place: get("place"),
                  labels,
                  topic: Number(get("topic")),
                })
              ) {
                setSearch("");
                setFilter("Created");
                dialog.current?.close();
              }
            }}
          >
            <h2>Start a relay</h2>
            <p>
              Public board. Leave out private addresses and contact details.
            </p>
            <label>
              Goal
              <input name="title" required maxLength={75} />
            </label>
            <label>
              Area or online
              <input name="place" required maxLength={50} />
            </label>
            <label>
              Category
              <select name="topic">
                {topics.map((t, i) => (
                  <option key={t} value={i}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              How to help
              <textarea name="details" required maxLength={500} />
            </label>
            <label>
              Tasks · one per line
              <textarea name="tasks" required maxLength={648} />
            </label>
            <button disabled={busy} className="primary">
              Publish relay
            </button>
          </form>
        ) : current ? (
          <div>
            <b>{sample ? "EXAMPLE · LOCAL ONLY" : current.place}</b>
            <h2>{current.title}</h2>
            <p>{current.details}</p>
            {current.steps.every((s) => s.done) && <h3>All tasks complete!</h3>}
            {current.steps.map((s, index) => (
              <article key={index}>
                {s.label}
                {s.done ? (
                  <strong>✓ Done</strong>
                ) : s.by === me ? (
                  <>
                    <button
                      disabled={busy}
                      onClick={() => send("release", { index })}
                    >
                      Release
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => send("finish", { index })}
                    >
                      Finish
                    </button>
                  </>
                ) : s.by ? (
                  "Taken"
                ) : (
                  <button
                    disabled={busy}
                    onClick={() => send("take", { index })}
                  >
                    Volunteer
                  </button>
                )}
              </article>
            ))}
            <h3>Coordination notes</h3>
            {current.notes.map((n, i) => (
              <p key={i}>{n}</p>
            ))}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const note = String(new FormData(f).get("note")).trim();
                if (note && (await send("note", { note }))) f.reset();
              }}
            >
              <input
                required
                name="note"
                maxLength={300}
                placeholder="Add a public update"
              />
              <button disabled={busy} className="primary">
                Post update
              </button>
            </form>
            <button
              onClick={async () => {
                const url =
                  location.origin + "/?relay=" + encodeURIComponent(id);
                try {
                  await navigator.clipboard.writeText(url);
                  toast.success("Link copied");
                } catch {
                  prompt("Copy link", url);
                }
              }}
            >
              <Share2 />
              Copy link
            </button>
          </div>
        ) : (
          <p>{live.isLoading ? "Loading…" : "Relay unavailable"}</p>
        )}
      </dialog>
    </div>
  );
}
