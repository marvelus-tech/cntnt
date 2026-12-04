import type { ReactNode } from "react";
import styles from "./StudioCanvas.module.css";

interface StudioCanvasProps {
  children: ReactNode;
}

export function StudioCanvas({ children }: StudioCanvasProps) {
  return <div className={styles.canvas}>{children}</div>;
}