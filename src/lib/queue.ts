export type ServiceKey = "consulta" | "retorno" | "exames" | "vacina";
export type Ticket = {
  id: string;
  code: string;
  service: ServiceKey;
  priority: boolean;
  createdAt: number;
};

const KEY = "clinic.queue.v1";

export const SERVICES: Record<
  ServiceKey,
  { label: string; prefix: string; description: string }
> = {
  consulta: { label: "Consulta", prefix: "C", description: "Atendimento médico agendado" },
  retorno: { label: "Retorno", prefix: "R", description: "Revisão pós-consulta" },
  exames: { label: "Exames", prefix: "E", description: "Coleta e exames clínicos" },
  vacina: { label: "Vacinação", prefix: "V", description: "Sala de imunização" },
};

function read(): Ticket[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function write(list: Ticket[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event("queue:update"));
}

export function issueTicket(service: ServiceKey, priority: boolean): Ticket {
  const list = read();
  const todays = list.filter((t) => t.service === service).length + 1;
  const num = String(todays).padStart(3, "0");
  const code = `${priority ? "P" : ""}${SERVICES[service].prefix}${num}`;
  const ticket: Ticket = {
    id: crypto.randomUUID(),
    code,
    service,
    priority,
    createdAt: Date.now(),
  };
  write([...list, ticket]);
  return ticket;
}

export function getQueue(): Ticket[] {
  return read();
}

export function resetQueue() {
  write([]);
}
