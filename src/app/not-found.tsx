import Link from "next/link";
import { SGLogo } from "@/components/brand/sg-logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <SGLogo size={72} />
      <h1 className="mt-8 text-3xl font-semibold">This page isn&apos;t here</h1>
      <p className="mt-2 text-muted">The link may be old. Head back and set a gain.</p>
      <Link href="/" className={`${buttonVariants()} mt-8`}>Go home</Link>
    </div>
  );
}
