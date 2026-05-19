# Servidor LAN Offline — Clínica

Servidor Node.js que roda numa máquina da clínica e mantém **totem, painel e atendimento sincronizados pela rede local**, sem depender de internet.

- HTTP REST + WebSocket numa única porta (`3001`)
- Banco **SQLite** local (arquivo `clinica.db`)
- Sincronia em tempo real via WebSocket (broadcast para todos os terminais)

---

## 1. Instalação no PC servidor

Requisitos: **Node.js 20+** ([download](https://nodejs.org)).

```bash
cd lan-server
npm install
npm start
```

Saída esperada:
```
  Clínica LAN Server
  ──────────────────
  HTTP + WS:  http://0.0.0.0:3001
  Banco:      C:\...\lan-server\clinica.db
  Terminais:  configure VITE_LAN_SERVER_URL=http://<ip-deste-pc>:3001
```

> Descubra o IP do PC servidor com `ipconfig` (Windows) ou `ip a` (Linux).
> Exemplo: `192.168.0.10`.

---

## 2. Liberar a porta no firewall do Windows

```powershell
New-NetFirewallRule -DisplayName "Clinica LAN" -Direction Inbound -LocalPort 3001 -Protocol TCP -Action Allow
```

---

## 3. Rodar como serviço Windows (inicia com o PC)

Usando [NSSM](https://nssm.cc/download):

```cmd
nssm install ClinicaLAN "C:\Program Files\nodejs\node.exe" "C:\caminho\lan-server\server.mjs"
nssm set ClinicaLAN AppDirectory "C:\caminho\lan-server"
nssm start ClinicaLAN
```

Logs em `C:\caminho\lan-server\` (ou configure `nssm set ClinicaLAN AppStdout ...`).

---

## 4. Apontar os terminais para o servidor LAN

Os terminais (totem/painel/atendimento) precisam usar o servidor LAN em vez da Lovable Cloud.

**Próximo passo (eu posso fazer):** adaptar `src/lib/queue.ts` e `src/lib/panel.ts` para falar com este servidor quando a variável `VITE_LAN_SERVER_URL` estiver definida — caindo de volta para Lovable Cloud caso contrário.

Para isso me peça: **"adapte o frontend para usar o servidor LAN"**.

Depois disso, no PC de cada terminal, defina antes de buildar/abrir:
```
VITE_LAN_SERVER_URL=http://192.168.0.10:3001
```

Ou, se usar o `.exe` Electron, passe via variável do sistema:
```cmd
setx VITE_LAN_SERVER_URL "http://192.168.0.10:3001"
```

---

## Endpoints (referência)

| Método | Caminho | Descrição |
|---|---|---|
| GET  | `/health` | Status do servidor |
| GET  | `/api/tickets/waiting` | Senhas aguardando hoje |
| GET  | `/api/tickets/recent?limit=6` | Últimas chamadas |
| POST | `/api/tickets` | Emite senha `{ service, priority }` |
| POST | `/api/tickets/call-next` | Chama próxima `{ counter, service? }` |
| POST | `/api/tickets/:id/recall` | Rechama |
| POST | `/api/tickets/:id/done` | Marca como atendida |
| GET  | `/api/panel` | Configurações do painel |
| PATCH| `/api/panel` | Atualiza `{ media_mode, tv_url, ads }` |
| WS   | `/ws` | Eventos `{type:'tickets'}` / `{type:'panel'}` |

---

## Backup

Pare o serviço e copie `clinica.db` (e `clinica.db-wal`, `clinica.db-shm` se existirem). Pronto.
