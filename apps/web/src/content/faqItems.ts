export interface FaqItem {
  id: string;
  title: string;
  /** One or more paragraphs shown when expanded. */
  body: string[];
}

import { PRODUCT_DISPLAY_NAME } from "../lib/brand";

export const FAQ_INTRO =
  `Quick answers about Studio, credits, and exporting reels. Plain language on how ${PRODUCT_DISPLAY_NAME} works for creators today.`;

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "what-is-r33l",
    title: `What is ${PRODUCT_DISPLAY_NAME}?`,
    body: [
      `${PRODUCT_DISPLAY_NAME} is a social video studio. You add clips, stills, voiceover or a soundtrack, plus a short brief. We build a timed reel plan with on-brand captions you can preview in the browser.`,
      "When you are happy with it, download a vertical video for Instagram and similar feeds. Your uploads and brief stay tied to each run so you can reopen and refine it later.",
    ],
  },
  {
    id: "uploads",
    title: "What can I upload?",
    body: [
      "Studio accepts images, video, and audio, plus text documents (plain text, Markdown, PDF, DOCX) that give context for your brief.",
      "Drag files into the upload zone or pick them from your device. Video and audio can be up to 100 MB each, up to 250 MB total per reel. Text documents for brief context are up to 10 MB each. Unsupported types or oversize files are blocked before a run starts.",
      "Large clips upload to secure storage when you run Make reel. Refreshing the page may drop very large files from your browser draft; keep the tab open until analysis finishes.",
      "To generate a post caption from scratch, include at least one text document. For a reel from video or audio only, use Make reel or Analyze reel in Preview after you add media.",
    ],
  },
  {
    id: "credits",
    title: "How do credits work?",
    body: [
      "Signed-in accounts use credits for billable Studio work. Your balance appears in the header and on Settings → Billing, where you can buy top-ups ($5 for 100 credits or $15 for 350). Purchased credits last 12 months.",
      "Typical costs: 12 credits for a caption plus reel plan, 35 credits to export a reel up to about 12 seconds, or 40 credits if you generate and export in the same session (a small bundle discount).",
      "Generation only spends credits after a successful run. If Studio says you are short on credits, open Billing to top up before you try again.",
    ],
  },
  {
    id: "generation",
    title: "What happens when I generate?",
    body: [
      "Studio reads your brief and uploaded sources, then produces two things: caption copy you can post with the video, and a reel plan (timing, on-screen captions, and cuts) that drives the in-browser preview.",
      "Your brand style pack keeps hooks, captions, and pacing consistent with the look you chose. Tweak the brief or files and run again until the preview matches what you want.",
      "A full generate costs 12 credits on your account. You need to be signed in so we can apply the charge and save the run under Your work.",
    ],
  },
  {
    id: "sign-in",
    title: "Do I need to sign in?",
    body: [
      "You can open Studio and try the flow without an account. Drafts live in your browser until you clear them.",
      "Sign in with a magic link when you want to save runs, see them under Your work in the header, buy credits, and export reels. We email you one link; tap it and you are back in Studio.",
    ],
  },
  {
    id: "export-reel",
    title: "What is reel export?",
    body: [
      "Export turns your reel plan into a short vertical video with styled captions. Check timing in the browser preview before you download.",
      "When you export, Studio builds the full-quality file in the background. Progress shows in Studio and the download appears when it is ready.",
      "Export costs 35 credits for a reel up to about 12 seconds, or 40 credits if you already generated in the same session. You must be signed in with enough credits on your balance.",
    ],
  },
  {
    id: "generation-fails",
    title: "What if something fails?",
    body: [
      "Start with your brief and files: empty uploads, unsupported types, oversize files, or a missing text document when you expected a caption will stop the run early with a message in Studio.",
      "If you see a credits error, open Settings → Billing to top up, then retry. Failed generations do not spend credits.",
      "For a server or timeout error, wait a moment and try again. If it keeps failing, note what you clicked and the message shown, then contact support from the email on your account.",
    ],
  },
];