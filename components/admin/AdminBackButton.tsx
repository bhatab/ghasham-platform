import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/Button";

export function AdminBackButton({ href, label }: { href: string; label: string }) {
  return <Button asChild variant="outline"><Link href={href}><ArrowRight className="size-4" />{label}</Link></Button>;
}
