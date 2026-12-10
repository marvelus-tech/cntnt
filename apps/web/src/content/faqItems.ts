export interface FaqItem {
  id: string;
  title: string;
  /** One or more paragraphs shown when expanded. */
  body: string[];
  imageSrc: string;
  imageAlt: string;
}

export const FAQ_INTRO =
  "Quick answers about turning your notes, briefs, and docs into paste-ready Instagram captions, and when you want them, a Reel export. No jargon, just how cntnt Studio works.";

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: "what-is-cntnt",
    title: "What is cntnt?",
    body: [
      "cntnt is a caption harness. You add sources you already have, set a brief, and get on-brand Instagram copy you can paste into your post.",
      "When you are ready for motion, the same run can feed an in-browser Reel preview and an MP4 export. Sources stay the single source of truth.",
    ],
    imageSrc: "/faq/what-is-cntnt.webp",
    imageAlt: "Illustration of sources flowing into a Studio caption workspace.",
  },
  {
    id: "uploads",
    title: "What can I upload?",
    body: [
      "Plain text, Markdown, PDF, and DOCX. Drag files into the upload zone or pick them from your machine.",
      "Each file can be up to 5 MB. If a file is bigger or the type is not supported, Studio tells you before generation starts.",
    ],
    imageSrc: "/faq/uploads.webp",
    imageAlt: "Upload zone accepting document files for caption generation.",
  },
  {
    id: "generation",
    title: "How does generation work?",
    body: [
      "Your brief plus chunks from uploaded sources are sent to Grok on xAI. A style pack keeps the voice consistent with your brand rules.",
      "In production, the server needs a valid XAI_API_KEY. Without it, generation cannot call the model. Keys are managed outside the app at console.x.ai.",
    ],
    imageSrc: "/faq/generation.webp",
    imageAlt: "Prompt bar and angle controls used before generating a caption.",
  },
  {
    id: "sign-in",
    title: "Do I need to sign in?",
    body: [
      "You can try Studio without an account. Drafts live in your browser until you clear them.",
      "Sign in with a magic link to tie runs to your email and open run history on the Runs page. The link is one click from your inbox.",
    ],
    imageSrc: "/faq/sign-in.webp",
    imageAlt: "App header showing sign-in and a signed-in email label.",
  },
  {
    id: "export-reel",
    title: "What is Export Reel?",
    body: [
      "Export Reel turns your caption and edit recipe into a short vertical video. You preview timing in the browser with Remotion before you commit.",
      "The final MP4 render runs on Modal when you export. Progress shows in Studio so you know when the file is ready to download.",
    ],
    imageSrc: "/faq/export-reel.webp",
    imageAlt: "Reel preview frame with playback controls in Studio.",
  },
  {
    id: "generation-fails",
    title: "What if generation fails?",
    body: [
      "Check your brief and files first. Empty uploads, unsupported types, or oversize files block the run early with a clear message.",
      "If the API errors out, confirm XAI_API_KEY is set for your deployment and active at console.x.ai. Offline sample mode still works without a key for UI demos.",
    ],
    imageSrc: "/faq/generation-fails.webp",
    imageAlt: "Troubleshooting hints for retrying caption generation.",
  },
];