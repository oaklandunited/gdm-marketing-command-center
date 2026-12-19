import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { LayoutDashboard, PenSquare, ClipboardCheck, CalendarDays } from "lucide-react";
import { ThemeModeSwitch } from "./ThemeModeSwitch";
import { useDraftList } from "../helpers/useDraftList";
import styles from "./AppShell.module.css";

export function AppShell({ children }: { children: ReactNode }) {
  const pending = useDraftList({ status: "pending_approval", brand: "all" });
  const pendingCount = pending.data?.counts.pending_approval ?? 0;
  const links = [
    { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/compose", label: "Compose", icon: PenSquare },
    { to: "/approvals", label: "Approvals", icon: ClipboardCheck, badge: pendingCount },
    { to: "/calendar", label: "Calendar", icon: CalendarDays },
  ];
  return (
    <div className={styles.shell}>
      <nav className={styles.bar} aria-label="Main">
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">GDM</span>
          <span className={styles.brandName}>Command Center</span>
        </div>
        <div className={styles.links}>
          {links.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ""}`}>
              <Icon className={styles.icon} />
              <span>{label}</span>
              {badge ? <span className={styles.badge}>{badge}</span> : null}
            </NavLink>
          ))}
        </div>
        <ThemeModeSwitch />
      </nav>
      <main className={styles.main}>{children}</main>
    </div>
  );
}