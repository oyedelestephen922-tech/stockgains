import type { UserSettings } from "@/lib/types";
import { uid } from "@/lib/utils";
import { repos } from "./repositories";

export const DEFAULT_SETTINGS: Omit<UserSettings, "id" | "userId"> = {
  theme: "dark",
  notifyOnTrigger: true,
  notifyOnTargetNear: true,
  targetNearThreshold: 2,
  defaultGainPreset: 10,
};

export const userService = {
  async getSettings(userId: string): Promise<UserSettings> {
    const [existing] = await repos.settings.list(userId);
    if (existing) return existing;
    return repos.settings.create({ id: uid("set"), userId, ...DEFAULT_SETTINGS });
  },
  updateSettings: (id: string, patch: Partial<UserSettings>) => repos.settings.update(id, patch),
};
