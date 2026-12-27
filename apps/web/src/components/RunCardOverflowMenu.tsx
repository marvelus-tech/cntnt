import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import { ApiResponseError, fetchJson } from "../lib/fetchJson";
import styles from "./RunCardOverflowMenu.module.css";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface RunCardOverflowMenuProps {
  runId: string;
  displayTitle: string;
  onRenamed: (briefPreview: string) => void;
  onDeleted: () => void;
}

type OverlayKind = "rename" | "delete" | null;

export function RunCardOverflowMenu({
  runId,
  displayTitle,
  onRenamed,
  onDeleted,
}: RunCardOverflowMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [overlay, setOverlay] = useState<OverlayKind>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const renameTitleId = useId();
  const deleteTitleId = useId();

  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const openRename = useCallback(() => {
    closeMenu();
    setRenameValue(displayTitle === "Untitled project" ? "" : displayTitle);
    setRenameError(null);
    setOverlay("rename");
  }, [closeMenu, displayTitle]);

  const openDelete = useCallback(() => {
    closeMenu();
    setOverlay("delete");
  }, [closeMenu]);

  const closeOverlay = useCallback(() => {
    if (busy) return;
    setOverlay(null);
    setRenameError(null);
    triggerRef.current?.focus();
  }, [busy]);

  useEffect(() => {
    if (!menuOpen) return;

    const menu = menuRef.current;
    if (!menu) return;

    const focusables = Array.from(
      menu.querySelectorAll<HTMLElement>(FOCUSABLE),
    );
    focusables[0]?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu();
        triggerRef.current?.focus();
      }
    }

    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      closeMenu();
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [menuOpen, closeMenu]);

  useEffect(() => {
    if (!overlay) return;

    const node = overlayRef.current;
    if (!node) return;

    const focusables = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE));
    const first = focusables[0];
    first?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeOverlay();
        return;
      }
      if (event.key !== "Tab" || focusables.length === 0) return;
      const active = document.activeElement;
      const last = focusables[focusables.length - 1];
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

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [overlay, closeOverlay]);

  useEffect(() => {
    if (overlay === "rename") {
      renameInputRef.current?.select();
    }
  }, [overlay]);

  async function submitRename(event: FormEvent) {
    event.preventDefault();
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError("Enter a name.");
      return;
    }
    setBusy(true);
    setRenameError(null);
    try {
      const { response, data } = await fetchJson<{
        run?: { briefPreview: string };
        error?: string;
      }>(`/api/runs/${encodeURIComponent(runId)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ briefPreview: trimmed }),
      });
      if (!response.ok) {
        throw new Error(data.error ?? "Could not rename");
      }
      const next = data.run?.briefPreview ?? trimmed;
      onRenamed(next);
      setOverlay(null);
      triggerRef.current?.focus();
    } catch (e) {
      const message =
        e instanceof ApiResponseError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Could not rename";
      setRenameError(message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      const { response, data } = await fetchJson<{ error?: string }>(
        `/api/runs/${encodeURIComponent(runId)}`,
        { method: "DELETE", credentials: "include" },
      );
      if (!response.ok) {
        throw new Error(data.error ?? "Could not delete");
      }
      onDeleted();
      setOverlay(null);
    } catch {
      setOverlay(null);
      triggerRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  const overlayNode =
    overlay && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={overlayRef}
            className={styles.overlay}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && overlay === "rename") {
                closeOverlay();
              }
            }}
          >
            {overlay === "rename" ? (
              <form
                className={styles.panel}
                role="dialog"
                aria-modal="true"
                aria-labelledby={renameTitleId}
                onSubmit={(event) => void submitRename(event)}
              >
                <h2 id={renameTitleId} className={styles.panelTitle}>
                  Rename project
                </h2>
                <label className={styles.label} htmlFor={`${renameTitleId}-input`}>
                  Name
                </label>
                <input
                  ref={renameInputRef}
                  id={`${renameTitleId}-input`}
                  className={styles.input}
                  value={renameValue}
                  onChange={(event) => setRenameValue(event.target.value)}
                  disabled={busy}
                  autoComplete="off"
                />
                {renameError ? (
                  <p className={styles.fieldError} role="alert">
                    {renameError}
                  </p>
                ) : null}
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={closeOverlay}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={busy}
                  >
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <div
                className={styles.panel}
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={deleteTitleId}
                aria-describedby={`${deleteTitleId}-desc`}
              >
                <h2 id={deleteTitleId} className={styles.panelTitle}>
                  Delete this project?
                </h2>
                <p id={`${deleteTitleId}-desc`} className={styles.panelDesc}>
                  <strong>{displayTitle}</strong> will be removed from your work
                  list. This cannot be undone.
                </p>
                <div className={styles.actions}>
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={closeOverlay}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={styles.btnDestructive}
                    onClick={() => void confirmDelete()}
                    disabled={busy}
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <div
        className={styles.root}
        ref={rootRef}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
      >
        <button
          ref={triggerRef}
          type="button"
          className={styles.trigger}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-controls={menuId}
          aria-label={`Project actions for ${displayTitle}`}
          onClick={(event) => {
            event.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
        >
          <span className={styles.dots} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
        {menuOpen ? (
          <div
            ref={menuRef}
            id={menuId}
            className={styles.menu}
            role="menu"
            aria-label={`Actions for ${displayTitle}`}
          >
            <button
              type="button"
              className={styles.menuItem}
              role="menuitem"
              onClick={openRename}
            >
              Rename
            </button>
            <button
              type="button"
              className={styles.menuItemDestructive}
              role="menuitem"
              onClick={openDelete}
            >
              Delete
            </button>
          </div>
        ) : null}
      </div>
      {overlayNode}
    </>
  );
}