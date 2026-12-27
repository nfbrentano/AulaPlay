"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChartIcon,
  BookOpenIcon,
  ClockIcon,
  CloseIcon,
  GameButton,
  HomeIcon,
  MenuIcon,
  PageHeader,
  ShieldIcon,
  type PageHeaderBack,
} from "@/components/ui";
import { checkIsAdmin } from "@/lib/admin-firestore";
import { isLibraryEnabled } from "@/lib/school-library";
import { useAuth } from "./AuthProvider";
import { useLocale } from "./LocaleProvider";
import { UserMenu } from "./UserMenu";

function normalizeRoutePath(pathname: string | null | undefined): string {
  const raw = (pathname ?? "/").trim();
  if (!raw || raw === "/") return "/";
  return raw.replace(/\/+$/, "") || "/";
}

function isNavItemActive(currentPath: string, href: string): boolean {
  if (href === "/") return currentPath === "/";
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

interface TeacherPageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  eyebrow?: ReactNode;
  back?: PageHeaderBack;
  /** Shows the global `<nav>` bar. Defaults to `true`. */
  showNavigation?: boolean;
  /** Shows the secondary `Entrar com PIN` shortcut (`/j`). Defaults to `true`. */
  showPinShortcut?: boolean;
  className?: string;
  children?: ReactNode;
}

export function TeacherPageHeader({
  title,
  subtitle,
  eyebrow,
  back,
  showNavigation = true,
  showPinShortcut = true,
  className = "",
  children,
}: TeacherPageHeaderProps) {
  const pathname = usePathname();
  const currentPath = normalizeRoutePath(pathname);
  const { user, loading, isConfigured } = useAuth();
  const { t } = useLocale();
  const [isAdmin, setIsAdmin] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const toggleWrapRef = useRef<HTMLDivElement>(null);
  const navPanelId = "main-navigation-panel";

  useEffect(() => {
    if (!isConfigured || !user?.uid) {
      setIsAdmin(false);
      return;
    }
    let cancelled = false;
    void checkIsAdmin(user.uid)
      .then((ok) => {
        if (!cancelled) setIsAdmin(ok);
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isConfigured, user?.uid]);

  useEffect(() => {
    setNavOpen(false);
  }, [currentPath]);

  useEffect(() => {
    if (!navOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      setNavOpen(false);
      toggleWrapRef.current?.querySelector("button")?.focus();
    }
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Element;
      if (target.closest?.("dialog")) return;
      if (!headerRef.current?.contains(target)) {
        setNavOpen(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [navOpen]);

  const teacher = isConfigured && !loading ? user : null;
  const showTeacherRoutes = !isConfigured || Boolean(teacher);

  const navItems: Array<{ href: string; label: string; icon: ReactNode }> = [
    { href: "/", label: t.nav.home, icon: <HomeIcon /> },
  ];
  if (showTeacherRoutes) {
    if (isLibraryEnabled()) {
      navItems.push({
        href: "/library",
        label: t.nav.library,
        icon: <BookOpenIcon />,
      });
    }
    navItems.push({
      href: "/dashboard",
      label: t.nav.dashboard,
      icon: <BarChartIcon />,
    });
    navItems.push({
      href: "/history",
      label: t.nav.history,
      icon: <ClockIcon />,
    });
    if (isAdmin) {
      navItems.push({
        href: "/admin",
        label: t.nav.admin,
        icon: <ShieldIcon />,
      });
    }
  }

  const leftToggle = showNavigation ? (
    <div ref={toggleWrapRef} className="md:hidden">
      <GameButton
        variant="secondary"
        size="sm"
        aria-expanded={navOpen}
        aria-controls={navPanelId}
        aria-label={navOpen ? t.nav.closeMenuAria : t.nav.openMenuAria}
        leftIcon={navOpen ? <CloseIcon /> : <MenuIcon />}
        onClick={() => setNavOpen((prev) => !prev)}
      >
        <span className={back ? "sr-only" : "hidden sm:inline"}>
          {t.nav.menuBtn}
        </span>
      </GameButton>
    </div>
  ) : undefined;

  const navigationBar = showNavigation ? (
    <div
      id={navPanelId}
      className={`${
        navOpen ? "mt-3 flex" : "hidden"
      } flex-col gap-2 rounded-card border border-line bg-surface p-2 shadow-raised md:mt-3 md:flex md:flex-row md:items-center md:justify-between md:gap-2 md:rounded-none md:border-0 md:border-b md:border-line md:bg-transparent md:p-0 md:pb-2 md:shadow-none`}
    >
      <nav
        aria-label={t.nav.ariaLabel}
        className="flex flex-col gap-1 md:flex-row md:flex-nowrap md:items-center md:gap-1.5"
      >
        {navItems.map((item) => {
          const active = isNavItemActive(currentPath, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={() => setNavOpen(false)}
              className={`touch-target relative inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-control border px-3 py-2 text-sm transition-colors motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
                active
                  ? "border-line-control bg-surface font-bold text-content"
                  : "border-transparent font-semibold text-content-muted hover:bg-surface hover:text-content"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {active && (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute bottom-2.5 left-1 top-2.5 w-1 rounded-pill bg-focus md:hidden"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-3 right-3 hidden h-0.5 rounded-pill bg-focus md:block"
                  />
                </>
              )}
            </Link>
          );
        })}
      </nav>
      {showPinShortcut && (
        <div className="border-t border-line pt-2 md:hidden">
          <GameButton
            variant="secondary"
            accent="indigo"
            size="sm"
            href="/j"
            onClick={() => setNavOpen(false)}
            className="w-full justify-start"
          >
            {t.launcher.joinWithPinBtn}
          </GameButton>
        </div>
      )}
    </div>
  ) : undefined;

  return (
    <PageHeader
      headerRef={headerRef}
      className={className}
      brandHref="/"
      title={title}
      subtitle={subtitle}
      eyebrow={eyebrow}
      back={back}
      leftSlot={leftToggle}
      belowTopBar={navigationBar}
      menu={
        <>
          {showPinShortcut && (
            <div className="hidden md:inline-flex">
              <GameButton
                variant="secondary"
                accent="indigo"
                size="sm"
                href="/j"
                aria-label={t.launcher.joinWithPinBtn}
              >
                {t.launcher.joinWithPinBtn}
              </GameButton>
            </div>
          )}
          <UserMenu />
        </>
      }
    >
      {children}
    </PageHeader>
  );
}
