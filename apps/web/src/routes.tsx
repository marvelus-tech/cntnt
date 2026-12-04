import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { GeneratePage } from "./pages/GeneratePage";
import { HomePage } from "./pages/HomePage";

/** Every route must be registered here (no file-based magic). Paths: routePaths.ts */
export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "generate", element: <GeneratePage /> },
      { path: "auth/callback", element: <AuthCallbackPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);