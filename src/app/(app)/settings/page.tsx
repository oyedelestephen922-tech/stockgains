"use client";
import { useRouter } from "next/navigation";
import { useGainStore } from "@/store/gain-store";
import { useAuth } from "@/store/auth-provider";
import { useToast } from "@/store/toast-provider";
import { PageHeader } from "@/components/layout/page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { GAIN_PRESETS } from "@/lib/gain-math";
import { config, isMock } from "@/lib/config";
import { stockService } from "@/services";
import { getExecutionEngine } from "@/services/providers/execution";
import { resetMockData } from "@/services/repositories/mock-repository";
import { cn } from "@/lib/utils";
import { activeChain, shortAddress } from "@/lib/chains";
import { useWalletStatus, ConnectWalletButton } from "@/components/wallet/connect-wallet";

export default function SettingsPage() {
  const { settings, updateSettings, refresh } = useGainStore();
  const { user } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const wallet = useWalletStatus();
  if (!settings) return null;

  const save = async (patch: Parameters<typeof updateSettings>[0]) => {
    await updateSettings(patch);
    toast({ title: "Settings saved" });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Settings" />
      <Card>
        <CardHeader><CardTitle>Appearance</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm">Theme for the whole app</p>
          <ThemeToggle />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Gain defaults</CardTitle></CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="mb-2 text-sm">Default target when you set a gain</p>
            <div className="flex flex-wrap gap-2">
              {GAIN_PRESETS.map((p) => (
                <button key={p} onClick={() => save({ defaultGainPreset: p })} className={cn("rounded-full border px-4 py-2 text-sm font-semibold", settings.defaultGainPreset === p ? "border-primary bg-primary text-primary-fg" : "border-border hover:border-fg/40")}>+{p}%</button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm">Mark an order “target near” within</p>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 5].map((p) => (
                <button key={p} onClick={() => save({ targetNearThreshold: p })} className={cn("rounded-full border px-4 py-2 text-sm font-semibold", settings.targetNearThreshold === p ? "border-fg bg-fg text-bg" : "border-border hover:border-fg/40")}>{p}%</button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Notifications</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Row label="When a gain triggers" checked={settings.notifyOnTrigger} onChange={(v) => save({ notifyOnTrigger: v })} />
          <Row label="When a target is near" checked={settings.notifyOnTargetNear} onChange={(v) => save({ notifyOnTargetNear: v })} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Connections</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-2">
            <span className="text-muted">Wallet</span>
            <span className="flex items-center gap-3">
              <span className="font-semibold tabular">{wallet.isConnected ? shortAddress(wallet.address) : "Not connected"}</span>
              <ConnectWalletButton />
            </span>
          </div>
          <Info k="Network" v={`${activeChain.name} (${activeChain.id})`} />
          <Info k="Data" v={config.dataMode === "supabase" ? "Supabase" : "Demo storage (this browser)"} />
          <Info k="Market data" v={`${stockService.source.name}${stockService.source.simulated ? " (simulated)" : ""}`} />
          <Info k="Order execution" v={`${getExecutionEngine().name}${getExecutionEngine().simulated ? ": no real trades" : ""}`} />
          {isMock() && user && (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={async () => { resetMockData(user.id); await refresh(); toast({ title: "Demo data reset" }); router.push("/dashboard"); }}
            >
              Reset demo data
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <div className="flex items-center justify-between gap-4"><span className="text-sm">{label}</span><Switch checked={checked} onChange={onChange} label={label} /></div>;
}
function Info({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4"><span className="text-muted">{k}</span><span className="text-right font-semibold">{v}</span></div>;
}
