import Link from "next/link";
import { ChevronRight } from "lucide-react";

export default function ToolsBackLink({ href = "/tools", label }: { href?: string; label: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-sm font-bold text-muted-foreground transition-colors hover:text-brand">
      <ChevronRight className="size-4" />
      {label}
    </Link>
  );
}
