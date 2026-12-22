import { useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { EverenceBrandmark } from '../brand/EverenceBrandmark';
import { canOpenReports } from '../domain/reports';
import { useServices } from '../services';
import { actableUsers, useActingFor, useApp } from '../state/store';
import { Avatar, IconButton, Select } from '../ui/controls';
import { Icon, type IconName } from '../ui/Icon';
import { CommandPalette } from './CommandPalette';
import { ContactPicker } from './ContactPicker';
import { FeedbackNotices } from '../screens/common/MyFeedback';
import { AnnouncementBanners } from './Announcements';
import { ConnectionBanner, IdleAutoSave, RestoreBanner } from './Recovery';

function NavItem({ to, icon, children, count, alert, end }: { to: string; icon: IconName; children: ReactNode; count?: number; alert?: boolean; end?: boolean }) {
  const setSidebar = useApp((s) => s.setSidebar);
  return (
    <NavLink to={to} end={end} className="nav-item" onClick={() => setSidebar(false)}>
      <Icon name={icon} size={18} />
      <span className="grow ellipsis">{children}</span>
      {count ? <span className={['count', alert && 'alert'].filter(Boolean).join(' ')}>{count}</span> : null}
    </NavLink>
  );
}

/** A sidebar link that opens outside Folium (the Power BI report). */
function ExternalNavItem({ href, icon, children }: { href: string; icon: IconName; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="nav-item">
      <Icon name={icon} size={18} />
      <span className="grow ellipsis">{children}</span>
      <Icon name="arrowUpRight" size={14} className="c3" />
    </a>
  );
}

export function Sidebar() {
  const me = useApp((s) => s.me);
  const firm = useApp((s) => s.firm);
  const reports = canOpenReports(me, firm);
  const users = useApp((s) => s.users);
  const groups = useApp((s) => s.groups);
  const client = useApp((s) => s.client);
  const requests = useApp((s) => s.requests);
  const packet = useApp((s) => s.packet);
  const setActingFor = useApp((s) => s.setActingFor);
  const setSidebar = useApp((s) => s.setSidebar);
  const actingFor = useActingFor();
  const services = useServices();
  const [picking, setPicking] = useState(false);
  const navigate = useNavigate();

  const waiting = requests.filter((r) => r.status === 'Sent' || r.status === 'Viewed').length;
  const toFile = requests.filter((r) => r.status === 'Signed' && !r.uploadedToOnBase).length;
  const drafts = requests.filter((r) => r.status === 'Drafted').length;
  const policy = useApp((s) => s.policy);
  const canAct = me ? actableUsers(me, users, groups, policy) : [];
  // Assistants always pick a User; Users do when the firm lets them work as a colleague in their groups.
  const picker = me?.role === 'Assistant' || canAct.length > 1;

  return (
    <nav id="sidebar" className="sidebar" aria-label="Folium" tabIndex={-1}>
      <div className="sidebar-head">
        <EverenceBrandmark />
        <div className="product-name">
          <span>
            <b>Folium</b>
            <small>Forms &amp; e-signature</small>
          </span>
          {services.mode === 'demo' && (
            <span className="badge" style={{ marginLeft: 'auto' }} title="Running on sample data">
              Demo
            </span>
          )}
        </div>
      </div>

      <div className="sidebar-scroll">
        <NavItem to="/today" icon="calendar">
          Today
        </NavItem>

        {picker && (
          <div className="field" style={{ margin: '16px 0 0', padding: '0 2px' }}>
            <label htmlFor="acting-for" className="t-caption c3" style={{ paddingLeft: 8 }}>
              Working for
            </label>
            <Select id="acting-for" value={actingFor?.systemuserid} onChange={(e) => setActingFor(e.target.value)}>
              {canAct.map((u) => (
                <option key={u.systemuserid} value={u.systemuserid}>
                  {u.systemuserid === me?.systemuserid ? `${u.fullname} (you)` : u.fullname}
                </option>
              ))}
            </Select>
          </div>
        )}

        <button className="client-card" style={{ marginTop: 'var(--sp-4)' }} onClick={() => setPicking(true)} aria-label={client ? `Client: ${client.contact.fullname}. Change client` : 'Choose a client'}>
          {client ? <Avatar name={client.contact.fullname} size={34} alt /> : <span className="avatar" style={{ width: 34, height: 34, background: 'var(--fill-2)', color: 'var(--label-3)' }}><Icon name="person" size={18} /></span>}
          <span className="grow" style={{ minWidth: 0 }}>
            <span className="t-headline ellipsis" style={{ display: 'block' }}>{client ? client.contact.fullname : 'Choose a client'}</span>
            <span className="t-footnote c3 ellipsis" style={{ display: 'block' }}>
              {client ? `${client.contact.ev_clientid} · ${client.accounts.length} accounts` : 'Search Dynamics 365 contacts'}
            </span>
          </span>
          <Icon name="chevronDown" size={14} className="c3" />
        </button>

        <div className="sidebar-section">
          <h2>Forms</h2>
          <NavItem to="/" end icon="docs" count={packet.items.length || undefined}>
            Find forms
          </NavItem>
          <NavItem to="/packets" icon="tray">
            Saved packets
          </NavItem>
          <NavItem to="/recent" icon="clock">
            Recent & favorites
          </NavItem>
        </div>

        <div className="sidebar-section">
          <h2>Activity</h2>
          <NavItem to="/requests" icon="signature" count={waiting + toFile || undefined} alert={toFile > 0}>
            Signature requests
          </NavItem>
          <NavItem to="/drafts" icon="pencil" count={drafts || undefined}>
            Drafts & shared
          </NavItem>
        </div>

        {client && (
          <div className="sidebar-section">
            <h2>Client</h2>
            <NavItem to="/client" icon="person">
              Contact & accounts
            </NavItem>
          </div>
        )}

        {me?.role === 'Admin' && (
          <div className="sidebar-section">
            <h2>Administration</h2>
            <NavItem to="/admin/templates" icon="folder">
              Template library
            </NavItem>
            <NavItem to="/admin/people" icon="people">
              Users & groups
            </NavItem>
            <NavItem to="/admin/feedback" icon="flag">
              Form feedback
            </NavItem>
            <NavItem to="/admin/announcements" icon="bell">
              Announcements
            </NavItem>
            <NavItem to="/admin/firm" icon="building">
              Firm profiles
            </NavItem>
            <NavItem to="/admin/settings" icon="lock">
              Settings
            </NavItem>
            <NavItem to="/admin/readiness" icon="target">
              Readiness
            </NavItem>
            {reports && (
              <ExternalNavItem href={firm!.reportsUrl!} icon="chart">
                Reports
              </ExternalNavItem>
            )}
          </div>
        )}

        {me?.role !== 'Admin' && reports && (
          <div className="sidebar-section">
            <h2>Reporting</h2>
            <ExternalNavItem href={firm!.reportsUrl!} icon="chart">
              Reports
            </ExternalNavItem>
          </div>
        )}
      </div>

      <div className="sidebar-foot">
        <Avatar name={me?.fullname ?? '?'} size={30} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="t-callout ellipsis" style={{ fontWeight: 600 }}>{me?.fullname}</div>
          <div className="t-footnote c3 ellipsis">{me?.role === 'Assistant' ? `Assistant · for ${actingFor?.fullname ?? '—'}` : me?.role === 'Admin' ? 'Administrator' : me?.title}</div>
        </div>
        <IconButton icon="gear" label="Settings" onClick={() => (setSidebar(false), navigate('/settings'))} />
      </div>

      {picking && <ContactPicker onClose={() => setPicking(false)} />}
    </nav>
  );
}

/** A screen's top bar: title, back link, its actions and search. Also names the browser tab.
 * `heading`: the screen has no h1 of its own, so the title is it. */
export function Toolbar({ title, subtitle, children, back, heading }: { title?: ReactNode; subtitle?: ReactNode; children?: ReactNode; back?: { label: string; to: string }; heading?: boolean }) {
  const setSidebar = useApp((s) => s.setSidebar);
  const sidebarOpen = useApp((s) => s.sidebarOpen);
  const setPalette = useApp((s) => s.setPalette);
  const navigate = useNavigate();
  // Each screen names the browser tab, so the page title says where you are (WCAG 2.4.2).
  useEffect(() => {
    if (typeof title === 'string') document.title = `${title} – Folium`;
  }, [title]);
  return (
    <header className="toolbar">
      <IconButton icon="sidebar" label="Show sidebar" className="only-compact" aria-expanded={sidebarOpen} aria-controls="sidebar" data-sidebar-toggle onClick={() => setSidebar(true)} />
      {back && (
        <button className="btn btn-plain" onClick={() => navigate(back.to)} style={{ paddingLeft: 4 }}>
          <Icon name="chevronLeft" size={18} />
          {back.label}
        </button>
      )}
      <div className="grow" style={{ minWidth: 0 }}>
        {title && (heading ? <h1 className="toolbar-title">{title}</h1> : <div className="toolbar-title">{title}</div>)}
        {subtitle && <div className="toolbar-sub ellipsis">{subtitle}</div>}
      </div>
      {children}
      <button type="button" className="toolbar-search" aria-label="Search everything (⌘K)" title="Clients, forms and requests" onClick={() => setPalette(true)}>
        <Icon name="search" size={16} />
        <span>Search everything</span>
        <kbd className="kbd">⌘K</kbd>
      </button>
    </header>
  );
}

/** Whether the window is narrow enough that the sidebar is a drawer over the screen (base.css). */
function useCompact() {
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT).matches);
  useEffect(() => {
    const mq = window.matchMedia(COMPACT);
    const on = () => setCompact(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return compact;
}
const COMPACT = '(max-width: 860px)';

/** The window: sidebar, banners, the current screen in `main`, a skip link, and focus moved to each new screen. */
export function Shell({ children }: { children: ReactNode }) {
  const sidebarOpen = useApp((s) => s.sidebarOpen);
  const setSidebar = useApp((s) => s.setSidebar);
  const paletteOpen = useApp((s) => s.paletteOpen);
  const setPalette = useApp((s) => s.setPalette);
  const location = useLocation();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette(!useApp.getState().paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPalette]);

  const main = useRef<HTMLElement>(null);
  const firstPath = useRef(true);
  useEffect(() => {
    document.querySelector('.scroll')?.scrollTo({ top: 0 });
    main.current?.scrollTo({ top: 0 }); // short windows scroll the whole screen
    // A new screen takes focus, so keyboard and screen-reader users start at its top
    // instead of back in the sidebar. A screen that focuses a field itself goes after this.
    if (firstPath.current) firstPath.current = false;
    else {
      // However it got here (the search palette too), the drawer closes; the effect below then moves focus.
      setSidebar(false);
      if (!main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true });
    }
  }, [location.pathname, setSidebar]);

  // As a drawer, the open sidebar takes focus and the screen behind it is inert. Escape or
  // the scrim closes it and goes back to its button; a link goes on to its screen.
  const drawer = useCompact() && sidebarOpen;
  const wasDrawer = useRef(false);
  useEffect(() => {
    const nav = document.getElementById('sidebar');
    if (!drawer) {
      if (wasDrawer.current && (nav?.contains(document.activeElement) || document.activeElement === document.body)) main.current?.focus({ preventScroll: true });
      wasDrawer.current = false;
      return;
    }
    wasDrawer.current = true;
    nav?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && nav?.contains(e.target as Node)) closeDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);
  function closeDrawer() {
    // Render now, so the screen is no longer inert when its button takes focus.
    flushSync(() => setSidebar(false));
    main.current?.querySelector<HTMLElement>('[data-sidebar-toggle]')?.focus();
  }

  return (
    <div className="app" data-sidebar={sidebarOpen ? 'open' : undefined}>
      <a className="skip-link" href="#main" inert={drawer} onClick={(e) => (e.preventDefault(), main.current?.focus())}>
        Skip to content
      </a>
      <Sidebar />
      <div className="scrim" onClick={closeDrawer} aria-hidden="true" />
      <main id="main" ref={main} className="main" inert={drawer} tabIndex={-1} data-route={location.pathname}>
        <AnnouncementBanners />
        <ConnectionBanner />
        <RestoreBanner />
        <IdleAutoSave />
        <FeedbackNotices />
        {children}
      </main>
      {paletteOpen && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
