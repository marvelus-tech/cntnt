import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { initNativeShell, markNativeAppShell } from "./lib/native";
import { router } from "./routes";
import "./styles/global.css";
import "./styles/mobileUx.css";
import "./styles/nativeShell.css";

markNativeAppShell();
void initNativeShell();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);