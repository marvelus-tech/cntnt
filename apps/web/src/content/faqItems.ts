export interface FaqItem {
  id: string;
  title: string;
  /** One or more paragraphs shown when expanded. */
  body: string[];
}

import { PRODUCT_DISPLAY_NAME } from "../lib/brand";
import { EXPORT_MAX_SECONDS } from "../lib/creditsConfig";

export const FAQ_INTRO =
  `Quick answers about Studio, reel packs, and exporting. Plain language on how ${PRODUCT_DISPLAY_NAME} works for creators today.`;

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "what-is-r33l",
    title: `What is ${PRODUCT_DISPLAY_NAME}?`,
    body: [
      `${PRODUCT_DISPLAY_NAME} is a social video studio. You add clips, stills, voiceover or a soundtrack, plus a short brief. We build a timed reel plan with on-brand captions you can preview in the browser.`,
      "When you are happy with it, download a vertical video for Instagram and similar feeds. Your uploads and brief stay tied to each project so you can reopen and refine it later.",
    ],
  },
  {
    id: "uploads",
    title: "What can I upload?",
    body: [
      "Studio accepts images, video, and audio, plus text documents (plain text, Markdown, PDF, DOCX) that give context for your brief.",
      "Drag files into the upload zone or pick them from your device. Video and audio can be up to 100 MB each, up to 250 MB total per reel. Text documents for brief context are up to 10 MB each. Unsupported types or oversize files are blocked before analysis starts.",
      "Large clips upload to secure storage when you run Make reel. Refreshing the page may drop very large files from your browser draft; keep the tab open until analysis finishes.",
      "For a reel from video or audio, add your media and a short brief, then tap Make reel. To draft a post caption from notes only, include at least one text document with your brief.",
    ],
  },
  {
    id: "reels",
    title: "How do reels and billing work?",
    body: [
      "Signed-in accounts see a reel balance in the header and on Settings → Billing. Reels are what you spend for clean MP4 exports after you are happy with the preview.",
      "Starter is free: unlimited browser previews, caption tweaks, and one watermarked export up to 30 seconds. Reel Pack is $5 for 5 clean exports up to 30 seconds each. Creator Pack is $12 for 15 clean exports up to 60 seconds each. Creator Monthly is $19 per month for 25 clean exports up to 60 seconds each, plus caption presets and free re-exports while your subscription is active.",
      "Export sizing: up to 30 seconds uses 1 reel; 31 to 60 seconds uses 2 reels. Previews and edits in the browser do not spend reels.",
    ],
  },
  {
    id: "generation",
    title: "What happens when I make a reel?",
    body: [
      "Studio reads your brief and uploaded sources, then builds a reel plan (timing, on-screen captions, and cuts) that drives the in-browser preview. You can also get caption copy to post with the video when you include text in your brief.",
      "Your chosen look keeps hooks, captions, and pacing consistent. Tweak the brief or files and run again until the preview matches what you want.",
      "Previewing and editing in the browser stays free. You spend reels when you export a clean MP4, except for the one free watermarked trial export.",
    ],
  },
  {
    id: "sign-in",
    title: "Do I need to sign in?",
    body: [
      "You can open Studio and try the flow without an account. Drafts live in your browser until you clear them.",
      "Sign in with a magic link when you want to save projects, see them under Your work in the header, buy reel packs, and export reels. We email you one link; tap it and you are back in Studio.",
    ],
  },
  {
    id: "export-reel",
    title: "What is reel export?",
    body: [
      "Export turns your reel plan into a short vertical video with styled captions. Check timing in the browser preview before you download.",
      "When you export, Studio builds the full-quality file in the background. Progress shows in Studio and the download appears when it is ready.",
      `Exports up to 30 seconds use 1 reel from your balance; 31 to ${EXPORT_MAX_SECONDS} seconds use 2 reels. You must be signed in with enough reels, or use your free watermarked trial for a first export up to 30 seconds.`,
    ],
  },
  {
    id: "generation-fails",
    title: "What if something fails?",
    body: [
      "Start with your brief and files: empty uploads, unsupported types, oversize files, or a missing text document when you expected a caption will stop the run early with a message in Studio.",
      "If you need more reels to export, open Settings → Billing to buy a pack, then retry. Failed exports refund reels when billing applies a charge.",
      "For a server or timeout error, wait a moment and try again. If it keeps failing, note what you clicked and the message shown, then contact support from the email on your account.",
    ],
  },
];