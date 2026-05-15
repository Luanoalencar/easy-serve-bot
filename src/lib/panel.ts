import { supabase } from "@/integrations/supabase/client";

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
  const payload: Record<string, unknown> = {
    ...patch,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase
    .from("panel_settings")
    .update(payload)
    .eq("id", 1);
  if (error) throw error;
}
