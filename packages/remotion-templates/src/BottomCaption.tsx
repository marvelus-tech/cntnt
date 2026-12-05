import { AbsoluteFill } from "remotion";
import { HOOK_FONT_FAMILY } from "./fonts.js";

export type BottomCaptionProps = {
  text: string;
  highlightWord?: string;
  highlightColor?: string;
  color?: string;
};

export function BottomCaption({
  text,
  highlightWord,
  highlightColor = "#FFE566",
  color = "#FFFFFF",
}: BottomCaptionProps) {
  const parts = highlightWord
    ? splitHighlight(text, highlightWord)
    : [{ text, highlight: false }];

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        padding: "80px 48px 140px",
      }}
    >
      <p
        style={{
          fontFamily: HOOK_FONT_FAMILY,
          fontWeight: 700,
          fontSize: 40,
          lineHeight: 1.25,
          margin: 0,
          textAlign: "center",
          color,
          maxWidth: 920,
        }}
      >
        {parts.map((part, i) => (
          <span
            key={`${part.text}-${i}`}
            style={part.highlight ? { color: highlightColor } : undefined}
          >
            {part.text}
          </span>
        ))}
      </p>
    </AbsoluteFill>
  );
}

function splitHighlight(
  text: string,
  word: string,
): Array<{ text: string; highlight: boolean }> {
  const lower = text.toLowerCase();
  const target = word.toLowerCase();
  const idx = lower.indexOf(target);
  if (idx < 0) return [{ text, highlight: false }];
  return [
    { text: text.slice(0, idx), highlight: false },
    { text: text.slice(idx, idx + word.length), highlight: true },
    { text: text.slice(idx + word.length), highlight: false },
  ];
}