import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { initNativeShell } from "./lib/native";
import { router } from "./routes";
import "./styles/global.css";
import "./styles/mobileUx.css";

void initNativeShell();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);