import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { signInHref } from "../lib/safeReturnPath";
import styles from "./SignInGate.module.css";

interface SignInGateProps {
  title: string;
  message: string;
  returnPath: string;
  /** Optional secondary line below the primary CTA */
  footer?: ReactNode;
}

export function SignInGate({
  title,
  message,
  returnPath,
  footer,
}: SignInGateProps) {
  return (
    <section className={styles.wrap} aria-labelledby="sign-in-gate-heading">
      <div className={styles.card}>
        <h1 id="sign-in-gate-heading" className={styles.title}>
          {title}
        </h1>
        <p className={styles.message}>{message}</p>
        <Link className={styles.primary} to={signInHref(returnPath)}>
          Sign in with magic link
        </Link>
        {footer ? <div className={styles.footer}>{footer}</div> : null}
      </div>
    </section>
  );
}