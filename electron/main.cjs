// Electron main process — empacota o totem como app desktop Windows/macOS/Linux.
// Build:  npm run build && npx @electron/packager . "ClinicaTotem" --platform=win32 --arch=x64 --out=release --overwrite
//
// Roda em quiosque (tela cheia, sem barra) e aponta para a URL pública do app.
// A URL pode ser sobrescrita pela variável de ambiente TOTEM_URL (útil quando
// migrar para o servidor LAN local: TOTEM_URL=http://192.168.0.10:3000).

const { app, BrowserWindow, globalShortcut, Menu } = require("electron");
const path = require("path");

const DEFAULT_URL =
  process.env.TOTEM_URL ||
  "https://id-preview--bcdb61c5-fcde-4b93-a1a8-022f0fcc75b5.lovable.app";

// Rota inicial — passe --route=painel ou --route=atendimento ao executável
// para abrir direto no painel de chamada ou no console de atendimento.
function getInitialRoute() {
  const arg = process.argv.find((a) => a.startsWith("--route="));
  if (!arg) return "/";
  const r = arg.split("=")[1] || "/";
  return r.startsWith("/") ? r : `/${r}`;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1920,
    height: 1080,
    fullscreen: true,
    kiosk: true,
    autoHideMenuBar: true,
    backgroundColor: "#0f1f24",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);

  const target = new URL(getInitialRoute(), DEFAULT_URL).toString();
  win.loadURL(target);

  // Recarregar com F5, sair do quiosque com Ctrl+Shift+Q (apenas para suporte)
  win.webContents.on("before-input-event", (event, input) => {
    if (input.key === "F5") win.reload();
    if (input.control && input.shift && input.key.toLowerCase() === "q") app.quit();
  });
}

app.whenReady().then(() => {
  createWindow();
  // Bloqueia atalhos do sistema que poderiam tirar do quiosque
  globalShortcut.register("Alt+F4", () => {});
  globalShortcut.register("CommandOrControl+W", () => {});
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
