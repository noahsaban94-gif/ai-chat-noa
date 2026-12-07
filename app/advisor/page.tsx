import type { Metadata } from "next"
import { AdvisorShell } from "@/components/advisor/advisor-shell"

export const metadata: Metadata = {
  title: "נועה · חוויית לקוח | ח. סבן חומרי בניין",
  description:
    "יועצת דיגיטלית מקצועית לאיטום – נתיב לקוח נפרד מדלפק הפנים. ח. סבן חומרי בניין (1994) בע״מ",
}

/**
 * נתיב מקביל ל-/chat – אין ייבוא של ChatShell.
 */
export default function AdvisorPage() {
  return <AdvisorShell />
}
