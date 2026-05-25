import { supabase } from "@/integrations/supabase/client";
import { isLan, lanFetch } from "./lan-client";

export type ServiceKey = "consulta" | "retorno" | "exames" | "vacina";
export type Status = "waiting" | "called" | "done" | "cancelled";

export type Ticket = {
  id: string;
  code: string;
  service: ServiceKey;
  priority: boolean;
  status: Status;
  counter: string | null;
  called_at: string | null;
  created_at: string;
};

export const SERVICES: Record<
  ServiceKey,
  { label: string; prefix: string; description: string }
> = {
  consulta: { label: "Consulta", prefix: "En", description: "Atendimento médico agendado" },
  retorno: { label: "Retorno", prefix: "R", description: "Revisão pós-consulta" },
  exames: { label: "Exames", prefix: "E", description: "Coleta e exames clínicos" },
  vacina: { label: "Vacinação", prefix: "V", description: "Sala de imunização" },
};

const startOfTodayIso = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};

export async function issueTicket(
  service: ServiceKey,
  priority: boolean,
): Promise<Ticket> {
  if (isLan()) {
    return lanFetch<Ticket>("/api/tickets", {
      method: "POST",
      body: { service, priority },
    });
  }

  const { count, error: cErr } = await supabase
    .from("tickets")
    .select("id", { count: "exact", head: true })
    .eq("service", service)
    .gte("created_at", startOfTodayIso());
  if (cErr) throw cErr;

  const next = (count ?? 0) + 1;
  const code = `${priority ? "P" : ""}${SERVICES[service].prefix}${String(next).padStart(3, "0")}`;

  const { data, error } = await supabase
    .from("tickets")
    .insert({ code, service, priority })
    .select()
    .single();
  if (error) throw error;
  return data as Ticket;
}

export async function getWaiting(): Promise<Ticket[]> {
  if (isLan()) return lanFetch<Ticket[]>("/api/tickets/waiting");

  const { data, error } = await supabase
    .from("tickets")
    .select("*")
    .eq("status", "waiting")
    .gte("created_at", startOfTodayIso())
    .order("priority", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Ticket[];
}

export async function getRecentCalls(limit = 6): Promise<Ticket[]> {
  if (isLan()) return lanFetch<Ticket[]>(`/api/tickets/recent?limit=${limit}`);

  const { data, error } = await supabase
    .from("tickets")
    .select("*")
    .in("status", ["called", "done"])
    .gte("created_at", startOfTodayIso())
    .order("called_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as Ticket[];
}

export async function callNext(counter: string, service?: ServiceKey): Promise<Ticket | null> {
  if (isLan()) {
    return lanFetch<Ticket | null>("/api/tickets/call-next", {
      method: "POST",
      body: { counter, service },
    });
  }

  let q = supabase
    .from("tickets")
    .select("*")
    .eq("status", "waiting")
    .gte("created_at", startOfTodayIso())
    .order("priority", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1);
  if (service) q = q.eq("service", service);
  const { data: rows, error } = await q;
  if (error) throw error;
  const next = rows?.[0] as Ticket | undefined;
  if (!next) return null;

  const { data: updated, error: uErr } = await supabase
    .from("tickets")
    .update({ status: "called", counter, called_at: new Date().toISOString() })
    .eq("id", next.id)
    .eq("status", "waiting")
    .select()
    .single();
  if (uErr) throw uErr;
  return updated as Ticket;
}

export async function recallTicket(id: string): Promise<void> {
  if (isLan()) {
    await lanFetch(`/api/tickets/${id}/recall`, { method: "POST" });
    return;
  }
  const { error } = await supabase
    .from("tickets")
    .update({ called_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function markDone(id: string): Promise<void> {
  if (isLan()) {
    await lanFetch(`/api/tickets/${id}/done`, { method: "POST" });
    return;
  }
  const { error } = await supabase.from("tickets").update({ status: "done" }).eq("id", id);
  if (error) throw error;
}
