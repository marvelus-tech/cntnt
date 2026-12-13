export interface FaqItem {
  id: string;
  title: string;
  /** One or more paragraphs shown when expanded. */
  body: string[];
}

import { PRODUCT_DISPLAY_NAME } from "../lib/brand";

export const FAQ_INTRO =
  `Quick answers about dropping your media into Studio, getting a styled reel with captions, and exporting to post. No jargon, just how ${PRODUCT_DISPLAY_NAME} works today.`;

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "what-is-r33l",
    title: `What is ${PRODUCT_DISPLAY_NAME}?`,
    body: [
      `${PRODUCT_DISPLAY_NAME} is a social video studio. You add clips, stills, voiceover or soundtrack, plus a short brief. We generate an edit recipe with on-brand captions and timing you can preview in the browser.`,
      "When you are happy with it, export a vertical MP4 for Instagram and similar feeds. Your uploads and brief stay the source of truth for each run.",
    ],
  },
  {
    id: "uploads",
    title: "What can I upload?",
    body: [
      "Studio accepts images, video, and audio, plus text documents (plain text, Markdown, PDF, DOCX) for context in your brief.",
      "Drag files into the upload zone or pick them from your machine. Each file can be up to 5 MB. Unsupported types or oversize files are blocked before generation starts.",
      "MVP note: the generate API still requires at least one text document to start a run. Video and images you add are stored with the session and feed the reel path as the pipeline catches up.",
    ],
  },
  {
    id: "generation",
    title: "How does generation work?",
    body: [
      "Your brief and source material are sent to Grok on xAI. A style pack keeps hooks, captions, and pacing aligned with your brand rules.",
      "You get caption copy for the post plus an EditRecipe that drives the in-browser reel preview. In production the server needs a valid XAI_API_KEY; keys are managed at console.x.ai.",
    ],
  },
  {
    id: "sign-in",
    title: "Do I need to sign in?",
    body: [
      "You can try Studio without an account. Drafts live in your browser until you clear them.",
      "Sign in with a magic link to save runs to your email and reopen them from Your work in the header. One click from your inbox.",
    ],
  },
  {
    id: "export-reel",
    title: "What is reel export?",
    body: [
      "Reel export turns your EditRecipe into a short vertical video with styled captions. You preview timing in the browser with Remotion before you commit.",
      "The final MP4 render runs on Modal when you export. Progress shows in Studio so you know when the file is ready to download.",
    ],
  },
  {
    id: "generation-fails",
    title: "What if generation fails?",
    body: [
      "Check your brief and files first. Empty uploads, unsupported types, or oversize files block the run early with a clear message.",
      "If the API errors out, confirm XAI_API_KEY is set for your deployment and active at console.x.ai. Offline sample mode still works without a key for UI demos.",
    ],
  },
];