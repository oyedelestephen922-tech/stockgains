import Link from "next/link";
import { SGLogo } from "@/components/brand/sg-logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EmptyState({ title, body, action }: { title: string; body: string; action?: { label: string; href: string } }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <SGLogo size={52} duration={5} />
      <h3 className="mt-5 font-sans text-base font-semibold">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-muted">{body}</p>
      {action && (
        <Link href={action.href} className={cn(buttonVariants({ size: "sm" }), "mt-5")}>
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function FullScreenLoader({ label = "Loading your gains" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4" role="status">
      <SGLogo size={64} duration={2.4} glow />
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}
