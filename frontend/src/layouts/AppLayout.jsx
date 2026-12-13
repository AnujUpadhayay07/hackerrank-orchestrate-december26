import { NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard, Play, Megaphone, Wallet, FlaskConical,
  Palette, FileSearch, ClipboardCheck, History, Settings,
  Search, Bell, Menu, Activity
} from "lucide-react";
import { useState } from "react";

const navigation = [
  {
    title: "WORKSPACE",
    items: [
      { name: "Overview", path: "/overview", icon: LayoutDashboard },
      { name: "Run Agent", path: "/run-agent", icon: Play },
      { name: "Campaign Analysis", path: "/campaigns", icon: Megaphone },
      { name: "Budget Allocation", path: "/allocations", icon: Wallet },
    ],
  },
  {
    title: "INTELLIGENCE",
    items: [
      { name: "A/B Testing", path: "/experiments", icon: FlaskConical },
      { name: "Creative Analysis", path: "/creatives", icon: Palette },
      { name: "Evidence Viewer", path: "/evidence", icon: FileSearch },
    ],
  },
  {
    title: "MONITORING",
    items: [
      { name: "Evaluation", path: "/evaluation", icon: ClipboardCheck },
      { name: "Run History", path: "/history", icon: History },
    ],
  },
];

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      {mobileOpen && (
        <button
          className="mobile-overlay"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Activity size={21} strokeWidth={2.3} />
          </div>
          <div>
            <div className="brand-name">orchestrate<span>.</span></div>
            <div className="brand-caption">CAMPAIGN INTELLIGENCE</div>
          </div>
          <button
            className="mobile-close"
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            ×
          </button>
        </div>

        <nav className="side-navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.title}>
              <div className="nav-heading">{group.title}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    end={item.path === "/overview"}
                    to={item.path}
                    key={item.path}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `nav-link ${isActive ? "active" : ""}`
                    }
                  >
                    <Icon size={17} />
                    <span>{item.name}</span>
                    {item.name === "Run Agent" && (
                      <span className="nav-live-dot" />
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot" />
            <span>Local processing enabled</span>
          </div>
          <NavLink to="/settings" className="nav-link settings-link">
            <Settings size={17} />
            <span>Settings</span>
          </NavLink>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="menu-button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumb">
              Workspace <span>/</span> <strong>Overview</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="environment">
              <span className="status-dot" />
              LOCAL ENVIRONMENT
            </div>
            <button className="icon-button" aria-label="Search">
              <Search size={18} />
            </button>
            <button
              className="icon-button notification-button"
              aria-label="Notifications"
            >
              <Bell size={18} />
              <i />
            </button>
          </div>
        </header>

        <div className="page-content">
          <Outlet />
        </div>

        <footer className="app-footer">
          <span>ORCHESTRATE <b>·</b> CAMPAIGN INTELLIGENCE</span>
          <span>LOCAL PROCESSING ENABLED</span>
        </footer>
      </main>
    </div>
  );
}
