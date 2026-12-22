import { OturumKorumasi } from "@/lib/oturum";
import { AppShell } from "@/components/shell/app-shell";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <OturumKorumasi><AppShell>{children}</AppShell></OturumKorumasi>;
}
