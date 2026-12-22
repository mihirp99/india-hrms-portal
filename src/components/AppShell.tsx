"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AppBar from "@mui/material/AppBar";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import AccessTime from "@mui/icons-material/AccessTime";
import AccountCircle from "@mui/icons-material/AccountCircle";
import Apartment from "@mui/icons-material/Apartment";
import Apps from "@mui/icons-material/Apps";
import AssignmentTurnedIn from "@mui/icons-material/AssignmentTurnedIn";
import Assessment from "@mui/icons-material/Assessment";
import Badge from "@mui/icons-material/Badge";
import BeachAccess from "@mui/icons-material/BeachAccess";
import Cake from "@mui/icons-material/Cake";
import Campaign from "@mui/icons-material/Campaign";
import Contacts from "@mui/icons-material/Contacts";
import Dashboard from "@mui/icons-material/Dashboard";
import EditCalendar from "@mui/icons-material/EditCalendar";
import Event from "@mui/icons-material/Event";
import ExitToApp from "@mui/icons-material/ExitToApp";
import ExpandLess from "@mui/icons-material/ExpandLess";
import ExpandMore from "@mui/icons-material/ExpandMore";
import Folder from "@mui/icons-material/Folder";
import History from "@mui/icons-material/History";
import HomeWork from "@mui/icons-material/HomeWork";
import ManageAccounts from "@mui/icons-material/ManageAccounts";
import FactCheck from "@mui/icons-material/FactCheck";
import Menu from "@mui/icons-material/Menu";
import NotificationsNone from "@mui/icons-material/NotificationsNone";
import Payments from "@mui/icons-material/Payments";
import PersonAdd from "@mui/icons-material/PersonAdd";
import Policy from "@mui/icons-material/Policy";
import ReceiptLong from "@mui/icons-material/ReceiptLong";
import RequestQuote from "@mui/icons-material/RequestQuote";
import Settings from "@mui/icons-material/Settings";
import type { SvgIconComponent } from "@mui/icons-material";
import ColorModeToggle from "@/components/ColorModeToggle";

const ICONS: Record<string, SvgIconComponent> = {
  dashboard: Dashboard,
  users: ManageAccounts,
  audit: History,
  approvals: FactCheck,
  notifications: NotificationsNone,
  employees: Badge,
  onboarding: PersonAdd,
  "onboarding-tasks": AssignmentTurnedIn,
  attendance: AccessTime,
  regularisation: EditCalendar,
  leave: BeachAccess,
  reports: Assessment,
  expenses: ReceiptLong,
  payroll: Payments,
  payslips: RequestQuote,
  exit: ExitToApp,
  "org-masters": Apartment,
  holidays: Event,
  policies: Policy,
  documents: Folder,
  wfh: HomeWork,
  "my-profile": AccountCircle,
  directory: Contacts,
  announcements: Campaign,
  settings: Settings,
  celebrations: Cake,
};

export interface NavItem {
  key: string;
  label: string;
  href: string;
  status: "live" | "in-progress" | "planned";
  /** Small count shown next to the label (for example requests waiting for you). */
  badge?: number;
  /** Sub-sections shown under this menu item. */
  children?: NavItem[];
}

function pathMatches(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function itemMatches(pathname: string, item: NavItem): boolean {
  if (pathMatches(pathname, item.href)) return true;
  return item.children?.some((child) => itemMatches(pathname, child)) ?? false;
}

interface Props {
  user: { name: string; email: string; roleLabel: string };
  nav: NavItem[];
  logoutAction: () => Promise<void>;
  /** Extra controls in the top bar before the role chip (holiday calendar, notification bell, announcements). */
  topBarExtra?: ReactNode;
  /** Company logo from settings, or the built-in SolidCAM logo. */
  logoSrc?: string;
  children: ReactNode;
}

const DRAWER_WIDTH = 288;

export default function AppShell({ user, nav, logoutAction, topBarExtra, logoSrc = "/solidcam-logo.svg", children }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [groupChoice, setGroupChoice] = useState<{ path: string; open: Record<string, boolean> }>({ path: "", open: {} });
  const pathname = usePathname();

  function groupOpen(item: NavItem): boolean {
    if (groupChoice.path === pathname && item.key in groupChoice.open) return groupChoice.open[item.key];
    return itemMatches(pathname, item);
  }

  function setGroup(key: string, open: boolean) {
    setGroupChoice((current) => ({
      path: pathname,
      open: { ...(current.path === pathname ? current.open : {}), [key]: open },
    }));
  }

  function renderItem(item: NavItem, nested = false, siblings: NavItem[] = []) {
    const Icon = ICONS[item.key] ?? Apps;
    const childItems = item.children ?? [];
    const bestSibling = nested
      ? siblings.filter((sibling) => pathMatches(pathname, sibling.href)).sort((a, b) => b.href.length - a.href.length)[0]
      : undefined;
    const selected = nested ? bestSibling?.key === item.key : itemMatches(pathname, item) && childItems.length === 0;
    const groupSelected = childItems.length > 0 && itemMatches(pathname, item);
    const expanded = childItems.length > 0 && groupOpen(item);
    return (
      <Box key={item.key}>
        <ListItemButton
          component={Link}
          href={item.href}
          selected={selected || (groupSelected && !expanded)}
          aria-expanded={childItems.length > 0 ? expanded : undefined}
          onClick={(event) => {
            if (childItems.length > 0 && !expanded) {
              event.preventDefault();
              setGroup(item.key, true);
              return;
            }
            setMobileOpen(false);
          }}
          sx={{ borderRadius: 2, mb: 0.25, pl: nested ? 4.5 : 2 }}
        >
          {nested ? null : (
            <ListItemIcon sx={{ minWidth: 40, color: selected || groupSelected ? "primary.main" : "text.secondary" }}>
              <Icon fontSize="small" />
            </ListItemIcon>
          )}
          <ListItemText primary={item.label} slotProps={{ primary: { variant: "body2", sx: { fontWeight: selected || groupSelected ? 700 : 500 } } }} />
          {item.status !== "live" && <Chip label="Soon" size="small" variant="outlined" sx={{ height: 20, fontSize: 11 }} />}
          {item.badge ? <Chip label={item.badge > 99 ? "99+" : item.badge} color="primary" size="small" aria-label={`${item.badge} waiting`} sx={{ height: 20, minWidth: 24, fontSize: 11 }} /> : null}
          {childItems.length > 0 ? (
            <IconButton
              size="small"
              edge="end"
              aria-label={expanded ? `Collapse ${item.label}` : `Expand ${item.label}`}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setGroup(item.key, !expanded);
              }}
              sx={{ ml: 0.5 }}
            >
              {expanded ? <ExpandLess fontSize="small" /> : <ExpandMore fontSize="small" />}
            </IconButton>
          ) : null}
        </ListItemButton>
        {childItems.length > 0 ? (
          <Collapse in={expanded} timeout="auto" unmountOnExit>
            <List component="div" disablePadding>
              {childItems.map((child) => renderItem(child, true, childItems))}
            </List>
          </Collapse>
        ) : null}
      </Box>
    );
  }

  const drawer = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <Toolbar sx={{ gap: 1 }}>
        <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: "0.12em", fontWeight: 700 }}>
          Menu
        </Typography>
      </Toolbar>
      <Divider />
      <List sx={{ px: 1, py: 1, overflowY: "auto", flex: 1 }} component="nav" aria-label="Main menu">
        {nav.map((item) => renderItem(item))}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar
        position="fixed"
        color="inherit"
        elevation={0}
        sx={{
          zIndex: (t) => t.zIndex.drawer + 1,
          borderBottom: "3px solid",
          borderColor: "primary.main",
          bgcolor: "background.paper",
          color: "text.primary",
        }}
      >
        <Toolbar sx={{ gap: { xs: 0.5, sm: 1.5 }, px: { xs: 1, sm: 3 } }}>
          <IconButton edge="start" size="small" onClick={() => setMobileOpen(true)} sx={{ display: { md: "none" } }} aria-label="Open menu">
            <Menu />
          </IconButton>
          <Box
            component={Link}
            href="/"
            aria-label="SolidCAM India HRMS home"
            sx={{ display: "flex", alignItems: "center", minWidth: 0, "& img": { height: { xs: 22, sm: 28 }, width: "auto", maxWidth: { xs: 108, sm: 150 }, objectFit: "contain" } }}
          >
            {logoSrc.startsWith("/api/") ? (
              // The uploaded logo is served by our own route, so it is not passed through the image optimizer.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoSrc} alt="Company logo" height={28} />
            ) : (
              <Image src={logoSrc} alt="SolidCAM" width={150} height={32} priority />
            )}
          </Box>
          <Typography variant="subtitle2" color="text.secondary" sx={{ display: { xs: "none", sm: "block" }, fontWeight: 700, letterSpacing: "0.08em" }}>
            INDIA HRMS
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Box sx={{ display: { xs: "none", sm: "flex" }, flexDirection: "column", alignItems: "flex-end", lineHeight: 1.2 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {user.name}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {user.email}
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0 }}>{topBarExtra}</Box>
          <ColorModeToggle size="small" />
          <Chip label={user.roleLabel} color="primary" size="small" sx={{ display: { xs: "none", sm: "flex" } }} />
          <Avatar sx={{ display: { xs: "none", sm: "flex" }, width: 32, height: 32, bgcolor: "secondary.main", color: "secondary.contrastText", fontSize: 14 }}>{user.name.charAt(0).toUpperCase()}</Avatar>
          <Box component="form" action={logoutAction} sx={{ flexShrink: 0 }}>
            <Button type="submit" variant="outlined" color="secondary" size="small" sx={{ whiteSpace: "nowrap", px: { xs: 1, sm: 1.5 } }}>
              Sign out
            </Button>
          </Box>
        </Toolbar>
      </AppBar>

      <Box component="aside" sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ display: { xs: "block", md: "none" }, "& .MuiDrawer-paper": { width: DRAWER_WIDTH } }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          open
          sx={{
            display: { xs: "none", md: "block" },
            "& .MuiDrawer-paper": {
              width: DRAWER_WIDTH,
              boxSizing: "border-box",
              bgcolor: "background.default",
              borderRightColor: "divider",
            },
          }}
        >
          {drawer}
        </Drawer>
      </Box>

      <Box component="main" sx={{ flex: 1, minWidth: 0, p: { xs: 2, md: 4 }, bgcolor: "background.default" }}>
        <Toolbar />
        {children}
      </Box>
    </Box>
  );
}
