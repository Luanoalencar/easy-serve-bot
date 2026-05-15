import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SERVICES, type ServiceKey, issueTicket, type Ticket, getWaiting } from "@/lib/queue";
import { supabase } from "@/integrations/supabase/client";
import { AppNav } from "@/components/app-nav";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Totem de Atendimento — Clínica Aurora" },
      { name: "description", content: "Retire sua senha de atendimento em poucos toques." },
    ],
  }),
  component: Kiosk,
});

type Step = "welcome" | "service" | "priority" | "ticket";

function Kiosk() {
  const [step, setStep] = useState<Step>("welcome");
  const [service, setService] = useState<ServiceKey | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [now, setNow] = useState(new Date());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (step !== "ticket") return;
    const id = setTimeout(() => reset(), 14000);
    return () => clearTimeout(id);
  }, [step]);

  function reset() {
    setStep("welcome");
    setService(null);
    setTicket(null);
  }

  async function confirmPriority(isPriority: boolean) {
    if (!service || busy) return;
    setBusy(true);
    try {
      const t = await issueTicket(service, isPriority);
      setTicket(t);
      setStep("ticket");
    } catch (e) {
      console.error(e);
      alert("Não foi possível emitir a senha. Procure a recepção.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-background flex flex-col">
      <Header now={now} />
      <section className="flex-1 flex items-stretch justify-center px-8 pb-20">
        <div className="w-full max-w-5xl flex flex-col">
          {step === "welcome" && <Welcome onStart={() => setStep("service")} />}
          {step === "service" && (
            <ServicePicker
              onPick={(s) => {
                setService(s);
                setStep("priority");
              }}
              onBack={reset}
            />
          )}
          {step === "priority" && service && (
            <PriorityPicker
              service={service}
              busy={busy}
              onPick={confirmPriority}
              onBack={() => setStep("service")}
            />
          )}
          {step === "ticket" && ticket && <TicketView ticket={ticket} onDone={reset} />}
        </div>
      </section>
      <Footer />
      <AppNav />
    </main>
  );
}

function Header({ now }: { now: Date }) {
  return (
    <header className="px-8 pt-8 pb-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 rounded-2xl bg-primary text-primary-foreground grid place-items-center shadow-[var(--shadow-soft)]">
          <Cross />
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Clínica Aurora</p>
          <h1 className="text-2xl text-foreground leading-tight">Totem de atendimento</h1>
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
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  const waiting = useWaitingCount();
  return (
    <div className="flex-1 grid place-items-center text-center">
      <div className="max-w-2xl">
        <p className="text-sm uppercase tracking-[0.22em] text-primary font-semibold">
          Bem-vindo(a)
        </p>
        <h2 className="mt-4 text-6xl md:text-7xl font-display text-foreground leading-[0.95]">
          Retire sua senha
          <span className="block italic text-primary">em poucos toques.</span>
        </h2>
        <p className="mt-6 text-lg text-muted-foreground">
          Toque na tela para iniciar. Caso precise de auxílio, dirija-se à recepção.
        </p>
        <button
          onClick={onStart}
          className="mt-12 group inline-flex items-center gap-4 rounded-3xl bg-primary px-12 py-7 text-primary-foreground text-2xl font-semibold shadow-[var(--shadow-glow)] transition-transform active:scale-[0.98] hover:translate-y-[-2px]"
        >
          Toque para começar
          <span className="h-10 w-10 rounded-full bg-primary-foreground/15 grid place-items-center transition-transform group-hover:translate-x-1">
            <Arrow />
          </span>
        </button>
        <div className="mt-14 inline-flex items-center gap-3 rounded-full bg-card border border-border px-5 py-2.5 text-sm text-muted-foreground shadow-[var(--shadow-soft)]">
          <span className="h-2 w-2 rounded-full bg-accent animate-pulse" />
          {waiting === 0
            ? "Sem ninguém na fila no momento"
            : `${waiting} ${waiting === 1 ? "pessoa" : "pessoas"} na fila`}
        </div>
      </div>
    </div>
  );
}

function ServicePicker({
  onPick,
  onBack,
}: {
  onPick: (s: ServiceKey) => void;
  onBack: () => void;
}) {
  return (
    <div className="flex-1 flex flex-col">
      <StepHeader
        eyebrow="Etapa 1 de 2"
        title="Qual atendimento você procura?"
        subtitle="Selecione abaixo o motivo da sua visita."
        onBack={onBack}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-2">
        {(Object.keys(SERVICES) as ServiceKey[]).map((key) => {
          const s = SERVICES[key];
          return (
            <button
              key={key}
              onClick={() => onPick(key)}
              className="group text-left rounded-3xl bg-card border border-border p-7 shadow-[var(--shadow-soft)] transition-all active:scale-[0.99] hover:border-primary hover:shadow-[var(--shadow-glow)]"
            >
              <div className="flex items-start justify-between">
                <div className="h-14 w-14 rounded-2xl bg-primary-soft text-primary grid place-items-center text-2xl font-display font-semibold">
                  {s.prefix}
                </div>
                <span className="h-10 w-10 rounded-full bg-secondary text-secondary-foreground grid place-items-center transition-transform group-hover:translate-x-1">
                  <Arrow />
                </span>
              </div>
              <h3 className="mt-6 text-2xl text-foreground">{s.label}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PriorityPicker({
  service,
  busy,
  onPick,
  onBack,
}: {
  service: ServiceKey;
  busy: boolean;
  onPick: (priority: boolean) => void;
  onBack: () => void;
}) {
  return (
    <div className="flex-1 flex flex-col">
      <StepHeader
        eyebrow={`Etapa 2 de 2 · ${SERVICES[service].label}`}
        title="Você tem atendimento prioritário?"
        subtitle="Gestantes, idosos (60+), pessoas com deficiência ou com crianças de colo."
        onBack={onBack}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-2">
        <button
          disabled={busy}
          onClick={() => onPick(false)}
          className="rounded-3xl bg-card border border-border p-8 text-left shadow-[var(--shadow-soft)] transition-all active:scale-[0.99] hover:border-primary disabled:opacity-50"
        >
          <p className="text-sm uppercase tracking-[0.18em] text-muted-foreground">Senha</p>
          <h3 className="mt-2 text-3xl text-foreground">Atendimento normal</h3>
          <p className="mt-3 text-muted-foreground">Continuarei na ordem de chegada.</p>
        </button>
        <button
          disabled={busy}
          onClick={() => onPick(true)}
          className="rounded-3xl bg-priority text-priority-foreground p-8 text-left shadow-[var(--shadow-glow)] transition-all active:scale-[0.99] hover:translate-y-[-2px] disabled:opacity-60"
        >
          <p className="text-sm uppercase tracking-[0.18em] opacity-80">Senha prioritária</p>
          <h3 className="mt-2 text-3xl">Tenho prioridade</h3>
          <p className="mt-3 opacity-90">Serei chamado(a) com preferência.</p>
        </button>
      </div>
    </div>
  );
}

function TicketView({ ticket, onDone }: { ticket: Ticket; onDone: () => void }) {
  const ahead = useAhead(ticket.id, ticket.priority);
  const issued = useMemo(
    () =>
      new Date(ticket.created_at).toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    [ticket.created_at],
  );

  return (
    <div className="flex-1 grid place-items-center">
      <div className="w-full max-w-2xl">
        <div
          className={`rounded-[2rem] p-10 text-center shadow-[var(--shadow-glow)] ${
            ticket.priority
              ? "bg-priority text-priority-foreground"
              : "bg-primary text-primary-foreground"
          }`}
        >
          <p className="text-sm uppercase tracking-[0.24em] opacity-85">
            {ticket.priority ? "Senha prioritária" : "Sua senha"}
          </p>
          <p className="mt-6 font-display text-[8rem] leading-none tabular-nums">{ticket.code}</p>
          <p className="mt-4 text-lg opacity-90">
            {SERVICES[ticket.service].label} · {SERVICES[ticket.service].description}
          </p>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4">
          <Stat label="Pessoas à frente" value={String(ahead)} />
          <Stat label="Emitida às" value={issued} />
        </div>
        <div className="mt-8 text-center">
          <p className="text-muted-foreground">Aguarde sua senha ser chamada no painel.</p>
          <button
            onClick={onDone}
            className="mt-5 inline-flex items-center gap-3 rounded-full bg-foreground text-background px-7 py-3.5 font-semibold transition-transform active:scale-[0.98]"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-card border border-border p-5 text-center shadow-[var(--shadow-soft)]">
      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-2xl font-display text-foreground tabular-nums">{value}</p>
    </div>
  );
}

function StepHeader({
  eyebrow,
  title,
  subtitle,
  onBack,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  onBack: () => void;
}) {
  return (
    <div className="mb-8">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <span className="rotate-180">
          <Arrow />
        </span>
        Voltar
      </button>
      <p className="mt-4 text-sm uppercase tracking-[0.22em] text-primary font-semibold">{eyebrow}</p>
      <h2 className="mt-2 text-4xl md:text-5xl font-display text-foreground leading-tight">
        {title}
      </h2>
      <p className="mt-3 text-muted-foreground max-w-xl">{subtitle}</p>
    </div>
  );
}

function Footer() {
  return (
    <footer className="px-8 py-5 text-xs text-muted-foreground flex items-center justify-between border-t border-border">
      <span>© Clínica Aurora · Recepção térreo</span>
      <span>Em caso de emergência, procure imediatamente a recepção.</span>
    </footer>
  );
}

function useWaitingCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const sync = async () => {
      try {
        const list = await getWaiting();
        if (live) setN(list.length);
      } catch (e) {
        console.error(e);
      }
    };
    sync();
    const ch = supabase
      .channel("kiosk-waiting")
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, sync)
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, []);
  return n;
}

function useAhead(ticketId: string, priority: boolean) {
  const [ahead, setAhead] = useState(0);
  useEffect(() => {
    let live = true;
    const sync = async () => {
      const list = await getWaiting();
      if (!live) return;
      const idx = list.findIndex((t) => t.id === ticketId);
      setAhead(Math.max(0, idx === -1 ? list.filter((t) => priority ? t.priority : true).length : idx));
    };
    sync();
    const ch = supabase
      .channel(`ahead-${ticketId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tickets" }, sync)
      .subscribe();
    return () => {
      live = false;
      supabase.removeChannel(ch);
    };
  }, [ticketId, priority]);
  return ahead;
}

function Arrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function Cross() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
