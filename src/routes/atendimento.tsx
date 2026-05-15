import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  SERVICES,
  callNext,
  getRecentCalls,
  getWaiting,
  markDone,
  recallTicket,
  type ServiceKey,
  type Ticket,
} from "@/lib/queue";
import {
  getPanelSettings,
  updatePanelSettings,
  type Ad,
  type MediaMode,
  type PanelSettings,
} from "@/lib/panel";
import { AppNav } from "@/components/app-nav";

export const Route = createFileRoute("/atendimento")({
  head: () => ({
    meta: [
      { title: "Atendimento — Clínica Aurora" },
      { name: "description", content: "Console do operador para chamada de senhas e configuração do painel." },
    ],
  }),
  component: AttendantConsole,
});

function AttendantConsole() {
  const [counter, setCounter] = useState<string>(() => {
    if (typeof window === "undefined") return "01";
    return localStorage.getItem("clinic.counter") ?? "01";
  });
  const [serviceFilter, setServiceFilter] = useState<ServiceKey | "all">("all");
  const [waiting, setWaiting] = useState<Ticket[]>([]);
  const [recent, setRecent] = useState<Ticket[]>([]);
  const [settings, setSettings] = useState<PanelSettings | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    localStorage.setItem("clinic.counter", counter);
  }, [counter]);

  useEffect(() => {
    let live = true;
    const sync = async () => {
      try {
        const [w, r, s] = await Promise.all([
          getWaiting(),
          getRecentCalls(8),
          getPanelSettings(),
        ]);
        if (!live) return;
        setWaiting(w);
        setRecent(r);
        setSettings(s);
      } catch (e) {
        console.error(e);
      }
    };
    sync();
    const ch = supabase
      .channel("attendant")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, sync)
      .on("postgres_changes", { event: "*", schema: "public", table: "panel_settings" }, sync)
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, []);

  async function handleCallNext() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await callNext(counter, serviceFilter === "all" ? undefined : serviceFilter);
      if (!res) alert("Nenhum paciente aguardando.");
    } catch (e) {
      console.error(e);
      alert("Falha ao chamar a próxima senha.");
    } finally {
      setBusy(false);
    }
  }

  const lastCalled = recent[0];

  return (
    <main className="min-h-screen bg-background pb-24">
      <header className="px-8 pt-8 pb-4 flex items-center justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
            Clínica Aurora
          </p>
          <h1 className="text-2xl text-foreground leading-tight">Console de atendimento</h1>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm text-muted-foreground">Guichê</label>
          <input
            type="text"
            value={counter}
            onChange={(e) => setCounter(e.target.value.slice(0, 4))}
            className="w-20 rounded-xl border border-border bg-card px-3 py-2 font-display text-xl text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </header>

      <section className="px-8 grid gap-6 grid-cols-1 lg:grid-cols-[1.2fr_1fr]">
        {/* Call panel */}
        <div className="space-y-6">
          <div className="rounded-3xl bg-card border border-border p-6 shadow-[var(--shadow-soft)]">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  Chamada
                </p>
                <h2 className="text-xl text-foreground">Próxima senha</h2>
              </div>
              <ServiceFilter value={serviceFilter} onChange={setServiceFilter} />
            </div>

            <button
              onClick={handleCallNext}
              disabled={busy || waiting.length === 0}
              className="w-full rounded-2xl bg-primary text-primary-foreground py-6 text-2xl font-semibold shadow-[var(--shadow-glow)] transition-transform active:scale-[0.99] disabled:opacity-50"
            >
              Chamar próxima senha
            </button>

            {lastCalled && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Última chamada
                  </p>
                  <p className="font-display text-3xl text-foreground tabular-nums">
                    {lastCalled.code}
                    <span className="ml-2 text-sm text-muted-foreground">
                      Guichê {lastCalled.counter}
                    </span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => recallTicket(lastCalled.id)}
                    className="rounded-full border border-border px-4 py-2 text-sm hover:bg-card"
                  >
                    Rechamar
                  </button>
                  <button
                    onClick={() => markDone(lastCalled.id)}
                    className="rounded-full bg-foreground text-background px-4 py-2 text-sm"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-3xl bg-card border border-border p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm uppercase tracking-[0.18em] text-muted-foreground">
                Aguardando ({waiting.length})
              </h3>
            </div>
            {waiting.length === 0 ? (
              <p className="text-muted-foreground/70 text-sm">Sem ninguém na fila.</p>
            ) : (
              <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {waiting.map((t) => (
                  <li
                    key={t.id}
                    className={`rounded-2xl border p-3 ${
                      t.priority
                        ? "bg-priority/10 border-priority/30 text-priority"
                        : "bg-secondary border-border text-secondary-foreground"
                    }`}
                  >
                    <p className="font-display text-2xl tabular-nums">{t.code}</p>
                    <p className="text-xs opacity-70 mt-0.5">
                      {SERVICES[t.service].label} ·{" "}
                      {new Date(t.created_at).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Panel settings */}
        <div className="space-y-6">
          <PanelConfig settings={settings} onChange={setSettings} />
          <RecentList items={recent} />
        </div>
      </section>

      <AppNav />
    </main>
  );
}

function ServiceFilter({
  value,
  onChange,
}: {
  value: ServiceKey | "all";
  onChange: (v: ServiceKey | "all") => void;
}) {
  const opts: { v: ServiceKey | "all"; label: string }[] = [
    { v: "all", label: "Todos" },
    ...(Object.keys(SERVICES) as ServiceKey[]).map((k) => ({ v: k, label: SERVICES[k].label })),
  ];
  return (
    <div className="flex flex-wrap gap-1.5 bg-secondary rounded-full p-1">
      {opts.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          className={`px-3 py-1.5 rounded-full text-xs ${
            value === o.v
              ? "bg-card text-foreground shadow-[var(--shadow-soft)]"
              : "text-muted-foreground"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PanelConfig({
  settings,
  onChange,
}: {
  settings: PanelSettings | null;
  onChange: (s: PanelSettings) => void;
}) {
  const [tvUrl, setTvUrl] = useState("");
  const [adTitle, setAdTitle] = useState("");
  const [adSubtitle, setAdSubtitle] = useState("");
  const [adAccent, setAdAccent] = useState("#0d7a5f");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setTvUrl(settings.tv_url ?? "");
  }, [settings?.id, settings?.tv_url]);

  if (!settings) {
    return <div className="rounded-3xl bg-card border border-border h-72 animate-pulse" />;
  }

  async function setMode(mode: MediaMode) {
    setSaving(true);
    try {
      await updatePanelSettings({ media_mode: mode });
      onChange({ ...settings!, media_mode: mode });
    } finally {
      setSaving(false);
    }
  }

  async function saveTvUrl() {
    setSaving(true);
    try {
      await updatePanelSettings({ tv_url: tvUrl || null });
      onChange({ ...settings!, tv_url: tvUrl || null });
    } finally {
      setSaving(false);
    }
  }

  async function addAd() {
    if (!adTitle.trim()) return;
    const ad: Ad = { title: adTitle.trim(), subtitle: adSubtitle.trim() || undefined, accent: adAccent };
    const next = [...settings!.ads, ad];
    setSaving(true);
    try {
      await updatePanelSettings({ ads: next });
      onChange({ ...settings!, ads: next });
      setAdTitle("");
      setAdSubtitle("");
    } finally {
      setSaving(false);
    }
  }

  async function removeAd(idx: number) {
    const next = settings!.ads.filter((_, i) => i !== idx);
    setSaving(true);
    try {
      await updatePanelSettings({ ads: next });
      onChange({ ...settings!, ads: next });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-3xl bg-card border border-border p-6 shadow-[var(--shadow-soft)] space-y-6">
      <div>
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Painel da sala</p>
        <h2 className="text-xl text-foreground">Mídia exibida</h2>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {(["ads", "tv", "off"] as MediaMode[]).map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            disabled={saving}
            className={`rounded-2xl border p-4 text-left transition-all ${
              settings.media_mode === m
                ? "bg-primary text-primary-foreground border-primary shadow-[var(--shadow-soft)]"
                : "bg-secondary text-secondary-foreground border-border hover:border-primary"
            }`}
          >
            <p className="font-semibold">
              {m === "ads" ? "Anúncios" : m === "tv" ? "TV / Stream" : "Desligado"}
            </p>
            <p className="text-xs opacity-80 mt-1">
              {m === "ads"
                ? "Rotação interna"
                : m === "tv"
                  ? "Transmissão externa"
                  : "Sem mídia"}
            </p>
          </button>
        ))}
      </div>

      {/* TV URL */}
      <div>
        <label className="text-sm text-muted-foreground">URL da TV / stream</label>
        <p className="text-xs text-muted-foreground/70 mt-0.5 mb-2">
          YouTube ao vivo, MP4/WebM, M3U8 ou qualquer página com player embutido.
        </p>
        <div className="flex gap-2">
          <input
            type="url"
            placeholder="https://www.youtube.com/watch?v=..."
            value={tvUrl}
            onChange={(e) => setTvUrl(e.target.value)}
            className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            onClick={saveTvUrl}
            disabled={saving}
            className="rounded-xl bg-foreground text-background px-4 py-2 text-sm disabled:opacity-50"
          >
            Salvar
          </button>
        </div>
      </div>

      {/* Ads list */}
      <div>
        <p className="text-sm text-muted-foreground mb-2">Anúncios internos ({settings.ads.length})</p>
        <ul className="space-y-2 mb-3">
          {settings.ads.map((ad, i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-3 rounded-xl bg-secondary p-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-8 w-8 rounded-lg shrink-0"
                  style={{ background: ad.accent ?? "#48788a" }}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{ad.title}</p>
                  {ad.subtitle && (
                    <p className="text-xs text-muted-foreground truncate">{ad.subtitle}</p>
                  )}
                </div>
              </div>
              <button
                onClick={() => removeAd(i)}
                className="text-xs text-muted-foreground hover:text-destructive shrink-0"
              >
                Remover
              </button>
            </li>
          ))}
        </ul>

        <div className="rounded-2xl border border-dashed border-border p-3 space-y-2">
          <input
            type="text"
            placeholder="Título do anúncio"
            value={adTitle}
            onChange={(e) => setAdTitle(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            type="text"
            placeholder="Subtítulo (opcional)"
            value={adSubtitle}
            onChange={(e) => setAdSubtitle(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground">Cor</label>
            <input
              type="color"
              value={adAccent}
              onChange={(e) => setAdAccent(e.target.value)}
              className="h-9 w-12 rounded-lg border border-border bg-background"
            />
            <button
              onClick={addAd}
              disabled={saving || !adTitle.trim()}
              className="ml-auto rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm disabled:opacity-50"
            >
              Adicionar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RecentList({ items }: { items: Ticket[] }) {
  return (
    <div className="rounded-3xl bg-card border border-border p-6 shadow-[var(--shadow-soft)]">
      <h3 className="text-sm uppercase tracking-[0.18em] text-muted-foreground mb-3">
        Histórico do dia
      </h3>
      {items.length === 0 ? (
        <p className="text-muted-foreground/70 text-sm">Nenhuma chamada hoje.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((t) => (
            <li key={t.id} className="py-2 flex items-center justify-between text-sm">
              <span className="font-display text-lg tabular-nums text-foreground">{t.code}</span>
              <span className="text-muted-foreground">
                Guichê {t.counter ?? "—"} ·{" "}
                {t.called_at
                  ? new Date(t.called_at).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
