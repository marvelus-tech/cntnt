import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import styles from "./ProfileMenu.module.css";

export type ProfileMenuVariant = "default" | "home";

interface ProfileMenuProps {
  email: string;
  onSignOut: () => void;
  variant?: ProfileMenuVariant;
}

function emailInitial(email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return "?";
  const local = trimmed.split("@")[0] ?? trimmed;
  const ch = local.charAt(0);
  return ch ? ch.toUpperCase() : "?";
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function ProfileMenu({
  email,
  onSignOut,
  variant = "default",
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const close = useCallback(() => setOpen(false), []);

  const toggle = useCallback(() => {
    setOpen((prev) => !prev);
  }, []);

  useEffect(() => {
    if (!open) return;

    const menu = menuRef.current;
    if (!menu) return;

    const focusables = Array.from(
      menu.querySelectorAll<HTMLElement>(FOCUSABLE),
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    first?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab" || focusables.length === 0) return;

      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first) {
          event.preventDefault();
          last?.focus();
        }
      } else if (active === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      close();
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open, close]);

  const shellClass =
    variant === "home" ? styles.rootHome : styles.rootDefault;

  return (
    <div className={shellClass} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        aria-label={`Account menu for ${email}`}
        onClick={toggle}
      >
        <span className={styles.avatar} aria-hidden="true">
          {emailInitial(email)}
        </span>
        <span className={styles.identityLabel} title={email}>
          {email}
        </span>
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          className={styles.menu}
          role="menu"
          aria-label="Account"
        >
          <p className={styles.email} role="presentation">
            {email}
          </p>
          <Link
            className={styles.menuLink}
            role="menuitem"
            to="/settings"
            onClick={close}
          >
            Settings
          </Link>
          <Link
            className={styles.menuLink}
            role="menuitem"
            to="/settings/billing"
            onClick={close}
          >
            Billing & reels
          </Link>
          <button
            type="button"
            className={styles.signOut}
            role="menuitem"
            onClick={() => {
              close();
              onSignOut();
            }}
          >
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}