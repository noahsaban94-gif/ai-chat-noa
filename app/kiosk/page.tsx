import type { Metadata } from "next"
import { KioskShell } from "@/components/kiosk/kiosk-shell"

export const metadata: Metadata = {
  title: "קיוסק מפרטים והזמנות | ח. סבן חומרי בניין",
  description:
    "עמדת קיוסק דיגיטלית בסניפי ח. סבן חומרי בניין — מפרטים טכניים, חישוב כמויות אוטומטי למ״ר, צ׳אט מומחה בזמן אמת ושיתוף הזמנה מהיר לוואטסאפ.",
}

export default function KioskPage() {
  return (
    <div className="h-dvh w-full overflow-y-auto bg-stone-50">
      <KioskShell />
    </div>
  )
}
