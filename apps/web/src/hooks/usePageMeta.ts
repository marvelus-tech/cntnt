import { useEffect } from "react";

interface PageMetaOptions {
  title: string;
  description: string;
  canonicalPath: string;
}

const SITE_ORIGIN = "https://r33l.si";

function setMetaByName(name: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setLinkCanonical(href: string) {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/** Per-route document title, meta description, and canonical for public legal pages. */
export function usePageMeta({ title, description, canonicalPath }: PageMetaOptions) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    setMetaByName("description", description);
    setLinkCanonical(`${SITE_ORIGIN}${canonicalPath}`);

    return () => {
      document.title = previousTitle;
    };
  }, [title, description, canonicalPath]);
}