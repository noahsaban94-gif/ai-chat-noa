import { AdvisorShell } from "@/components/advisor/advisor-shell"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "נועה AI · מדריכת דלפק חכמה | ח. סבן חומרי בניין",
  description: "מדריכת דלפק חכמה לזיהוי מק״ט, מפרטים טכניים ומוצרים נדרשים ומשלימים",
}

export default function AdvisorPage() {
  return <AdvisorShell />
}
