import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { SERVICES, getRecentCalls, getWaiting, type Ticket } from "@/lib/queue";
import { getPanelSettings, type PanelSettings, type Ad } from "@/lib/panel";
import { AppNav } from "@/components/app-nav";

export const Route = createFileRoute("/painel")({
  head: () => ({
    meta: [
      { title: "Painel de Chamada — Clínica Aurora" },
      { name: "description", content: "Painel de chamada de senhas em tempo real." },
    ],
  }),
  component: PanelView,
});

function PanelView() {
  const [recent, setRecent] = useState<Ticket[]>([]);
  const [waiting, setWaiting] = useState<Ticket[]>([]);
  const [settings, setSettings] = useState<PanelSettings | null>(null);
  const [now, setNow] = useState(new Date());
  const [flash, setFlash] = useState<Ticket | null>(null);
  const lastCalledId = useRef<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let live = true;

    const loadAll = async () => {
      try {
        const [r, w, s] = await Promise.all([
          getRecentCalls(7),
          getWaiting(),
          getPanelSettings(),
        ]);
        if (!live) return;
        setRecent(r);
        setWaiting(w);
        setSettings(s);
        if (r[0] && lastCalledId.current && r[0].id !== lastCalledId.current) {
          setFlash(r[0]);
          chime();
          setTimeout(() => setFlash(null), 6000);
        }
        lastCalledId.current = r[0]?.id ?? null;
      } catch (e) {
        console.error(e);
      }
    };

    loadAll();

    const ch = supabase
      .channel("panel-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, loadAll)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "panel_settings" },
        loadAll,
      )
      .subscribe();

    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, []);

  const current = recent[0] ?? null;
  const previous = recent.slice(1);

  return (
    <main className="min-h-screen bg-background flex flex-col">
      <header className="px-10 pt-8 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-primary text-primary-foreground grid place-items-center">
            <Pulse />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              Clínica Aurora
            </p>
            <h1 className="text-2xl text-foreground leading-tight">Painel de chamada</h1>
          </div>
        </div>
        <div className="text-right">
          <p className="text-3xl font-display tabular-nums text-foreground">
            {now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </p>
          <p className="text-xs text-muted-foreground capitalize">
            {now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
          </p>
        </div>
      </header>

      <section className="flex-1 grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-6 px-10 pb-10">
        {/* Left: current call + previous */}
        <div className="flex flex-col gap-6">
          <CurrentCall ticket={current} flashing={!!flash} />
          <PreviousCalls items={previous} />
        </div>

        {/* Right: media + waiting */}
        <div className="flex flex-col gap-6">
          <MediaArea settings={settings} />
          <WaitingStrip items={waiting} />
        </div>
      </section>

      <AppNav />
    </main>
  );
}

function CurrentCall({ ticket, flashing }: { ticket: Ticket | null; flashing: boolean }) {
  if (!ticket) {
    return (
      <div className="rounded-[2rem] bg-card border border-border p-10 text-center shadow-[var(--shadow-soft)] flex-1 grid place-items-center">
        <div>
          <p className="text-sm uppercase tracking-[0.24em] text-muted-foreground">
            Aguardando chamada
          </p>
          <p className="mt-4 font-display text-7xl text-muted-foreground/40">— — —</p>
        </div>
      </div>
    );
  }
  return (
    <div
      className={`rounded-[2rem] p-10 text-center shadow-[var(--shadow-glow)] flex-1 transition-all ${
        ticket.priority
          ? "bg-priority text-priority-foreground"
          : "bg-primary text-primary-foreground"
      } ${flashing ? "ring-8 ring-accent animate-pulse" : ""}`}
    >
      <p className="text-sm uppercase tracking-[0.28em] opacity-85">
        {ticket.priority ? "Senha prioritária" : "Chamando agora"}
      </p>
      <p className="mt-4 font-display text-[10rem] xl:text-[12rem] leading-[0.85] tabular-nums">
        {ticket.code}
      </p>
      <div className="mt-6 inline-flex items-center gap-3 rounded-full bg-white/15 px-6 py-3 text-xl backdrop-blur">
        <span className="opacity-80">Guichê</span>
        <strong className="font-display tabular-nums text-2xl">{ticket.counter ?? "—"}</strong>
        <span className="opacity-50">·</span>
        <span>{SERVICES[ticket.service].label}</span>
      </div>
    </div>
  );
}

function PreviousCalls({ items }: { items: Ticket[] }) {
  return (
    <div className="rounded-3xl bg-card border border-border p-6 shadow-[var(--shadow-soft)]">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm uppercase tracking-[0.18em] text-muted-foreground">
          Chamadas anteriores
        </h3>
        <span className="text-xs text-muted-foreground">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-muted-foreground/70 text-sm">Sem histórico ainda hoje.</p>
      ) : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {items.map((t) => (
            <li
              key={t.id}
              className={`rounded-2xl border p-4 ${
                t.priority
                  ? "bg-priority/10 border-priority/30 text-priority"
                  : "bg-secondary border-border text-secondary-foreground"
              }`}
            >
              <p className="font-display text-3xl tabular-nums">{t.code}</p>
              <p className="text-xs opacity-70 mt-1">
                Guichê {t.counter ?? "—"} ·{" "}
                {t.called_at
                  ? new Date(t.called_at).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MediaArea({ settings }: { settings: PanelSettings | null }) {
  if (!settings) {
    return <div className="rounded-3xl bg-card border border-border h-72 animate-pulse" />;
  }

  if (settings.media_mode === "off") {
    return (
      <div className="rounded-3xl bg-secondary border border-border p-8 grid place-items-center min-h-72 text-center">
        <p className="text-muted-foreground">Mídia desativada no painel.</p>
      </div>
    );
  }

  if (settings.media_mode === "tv" && settings.tv_url) {
    return <TvFrame url={settings.tv_url} />;
  }

  if (settings.media_mode === "tv" && !settings.tv_url) {
    return (
      <div className="rounded-3xl bg-secondary border border-border p-8 grid place-items-center min-h-72 text-center">
        <p className="text-muted-foreground">
          Modo TV ativo, mas sem URL configurada.
          <br />
          Configure em Atendimento.
        </p>
      </div>
    );
  }

  return <AdsRotator ads={settings.ads} />;
}

function TvFrame({ url }: { url: string }) {
  // Convert plain YouTube watch URLs to embed URLs
  const embed = (() => {
    try {
      const u = new URL(url);
      if (u.hostname.includes("youtube.com") && u.pathname === "/watch") {
        const v = u.searchParams.get("v");
        if (v) return `https://www.youtube.com/embed/${v}?autoplay=1&mute=1&controls=0&rel=0`;
      }
      if (u.hostname === "youtu.be") {
        return `https://www.youtube.com/embed${u.pathname}?autoplay=1&mute=1&controls=0&rel=0`;
      }
      return url;
    } catch {
      return url;
    }
  })();

  const isVideoFile = /\.(mp4|webm|m3u8)(\?.*)?$/i.test(url);

  return (
    <div className="rounded-3xl overflow-hidden border border-border bg-foreground/95 shadow-[var(--shadow-soft)] aspect-video">
      {isVideoFile ? (
        <video
          src={url}
          autoPlay
          muted
          playsInline
          loop
          controls={false}
          className="h-full w-full object-cover"
        />
      ) : (
        <iframe
          src={embed}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          className="h-full w-full border-0"
          title="Transmissão ao vivo"
        />
      )}
    </div>
  );
}

function AdsRotator({ ads }: { ads: Ad[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!ads.length) return;
    const id = setInterval(() => setI((x) => (x + 1) % ads.length), 7000);
    return () => clearInterval(id);
  }, [ads.length]);

  if (!ads.length) {
    return (
      <div className="rounded-3xl bg-secondary border border-border p-8 grid place-items-center min-h-72 text-center">
        <p className="text-muted-foreground">Nenhum anúncio cadastrado.</p>
      </div>
    );
  }
  const ad = ads[i];
  return (
    <div
      className="rounded-3xl p-10 min-h-72 aspect-video relative overflow-hidden text-primary-foreground shadow-[var(--shadow-glow)] flex flex-col justify-end"
      style={{
        backgroundImage: `radial-gradient(at 80% 0%, ${ad.accent ?? "#48788a"}cc, transparent 60%), linear-gradient(135deg, var(--primary), oklch(0.32 0.06 220))`,
      }}
    >
      <div className="absolute top-6 right-6 flex gap-1.5">
        {ads.map((_, k) => (
          <span
            key={k}
            className={`h-1.5 rounded-full transition-all ${
              k === i ? "w-8 bg-white" : "w-3 bg-white/30"
            }`}
          />
        ))}
      </div>
      <p className="text-xs uppercase tracking-[0.24em] opacity-80">Clínica Aurora informa</p>
      <h2 className="mt-3 font-display text-5xl xl:text-6xl leading-[0.95]">{ad.title}</h2>
      {ad.subtitle && (
        <p className="mt-3 text-lg opacity-90 max-w-xl">{ad.subtitle}</p>
      )}
    </div>
  );
}

function WaitingStrip({ items }: { items: Ticket[] }) {
  return (
    <div className="rounded-3xl bg-card border border-border p-5 shadow-[var(--shadow-soft)]">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm uppercase tracking-[0.18em] text-muted-foreground">
          Próximos na fila
        </h3>
        <span className="text-xs text-muted-foreground">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="text-muted-foreground/70 text-sm">Fila vazia no momento.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {items.slice(0, 12).map((t) => (
            <li
              key={t.id}
              className={`rounded-full px-4 py-1.5 text-sm font-display tabular-nums ${
                t.priority
                  ? "bg-priority text-priority-foreground"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {t.code}
            </li>
          ))}
          {items.length > 12 && (
            <li className="rounded-full px-4 py-1.5 text-sm text-muted-foreground bg-muted">
              +{items.length - 12}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function Pulse() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 12h4l2-7 4 14 2-7h6" />
    </svg>
  );
}

function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const playNote = (freq: number, start: number, dur = 0.18) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      o.type = "sine";
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
      o.start(ctx.currentTime + start);
      o.stop(ctx.currentTime + start + dur + 0.05);
    };
    playNote(880, 0);
    playNote(1320, 0.22);
    setTimeout(() => ctx.close(), 800);
  } catch {
    /* autoplay blocked */
  }
}
