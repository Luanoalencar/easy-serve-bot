import { Link, useRouterState } from "@tanstack/react-router";

const NAV = [
  { to: "/", label: "Totem" },
  { to: "/painel", label: "Painel" },
  { to: "/atendimento", label: "Atendimento" },
] as const;

export function AppNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="fixed bottom-4 left-[45%] -translate-x-1/2 z-50 bg-card/90 backdrop-blur border border-border rounded-full shadow-[var(--shadow-soft)] flex text-sm gap-[3px] px-[4px] py-[4px]">
      {NAV.map((n) => {
        const active = path === n.to;
        return (
          <Link
            key={n.to}
            to={n.to}
            className={`px-4 py-1.5 rounded-full transition-colors ${
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
