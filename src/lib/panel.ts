import { supabase } from "@/integrations/supabase/client";
import { isLan, lanFetch } from "./lan-client";

export type MediaMode = "ads" | "tv" | "off";

export type Ad = {
  title: string;
  subtitle?: string;
  accent?: string;
};

export type PanelSettings = {
  id: number;
  media_mode: MediaMode;
  tv_url: string | null;
  ads: Ad[];
  updated_at: string;
};

export async function getPanelSettings(): Promise<PanelSettings> {
  if (isLan()) return lanFetch<PanelSettings>("/api/panel");

  const { data, error } = await supabase
    .from("panel_settings")
    .select("*")
    .eq("id", 1)
    .single();
  if (error) throw error;
  return {
    ...data,
    ads: (data.ads as unknown as Ad[]) ?? [],
  } as PanelSettings;
}

export async function updatePanelSettings(
  patch: Partial<Pick<PanelSettings, "media_mode" | "tv_url" | "ads">>,
): Promise<void> {
  if (isLan()) {
    await lanFetch("/api/panel", { method: "PATCH", body: patch });
    return;
  }

  const { error } = await supabase
    .from("panel_settings")
    .update({
      ...(patch.media_mode !== undefined ? { media_mode: patch.media_mode } : {}),
      ...(patch.tv_url !== undefined ? { tv_url: patch.tv_url } : {}),
      ...(patch.ads !== undefined ? { ads: patch.ads as unknown as never } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1);
  if (error) throw error;
}
