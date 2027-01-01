import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { SignInPage } from "./pages/SignInPage";
import { GeneratePage } from "./pages/GeneratePage";
import { HomeEntryPage } from "./pages/HomeEntryPage";
import { RunsPage } from "./pages/RunsPage";
import { BillingPage } from "./pages/BillingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { VideoStudioPage } from "./pages/VideoStudioPage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { TermsPage } from "./pages/TermsPage";

/** Every route must be registered here (no file-based magic). Paths: routePaths.ts */
export const router = createBrowserRouter([
  {
    path: "/",
    element: <AppShell />,
    children: [
      { index: true, element: <HomeEntryPage /> },
      { path: "generate", element: <GeneratePage /> },
      { path: "studio/video", element: <VideoStudioPage /> },
      { path: "runs", element: <RunsPage /> },
      { path: "billing", element: <BillingPage /> },
      { path: "settings", element: <SettingsPage /> },
      { path: "settings/billing", element: <BillingPage /> },
      { path: "billing", element: <Navigate to="/settings/billing" replace /> },
      { path: "sign-in", element: <SignInPage /> },
      { path: "work", element: <Navigate to="/runs" replace /> },
      { path: "auth/callback", element: <AuthCallbackPage /> },
      { path: "privacy", element: <PrivacyPage /> },
      { path: "terms", element: <TermsPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);