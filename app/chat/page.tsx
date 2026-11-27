import { ChatShell } from "@/components/chat/chat-shell"
import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "נועה — מדריכת הדלפק החכמה | ח. סבן חומרי בניין",
  description: "מערכת פנימית חכמה לנציגי הדלפק והלוגיסטיקה של ח. סבן חומרי בניין (1994) בע״מ",
}

export default function ChatPage() {
  return <ChatShell />
}
