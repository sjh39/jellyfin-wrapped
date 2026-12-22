import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { getCurrentTimeframe } from "@/lib/timeframe";
import {
  type CardFormat,
  drawCard,
  readSlide,
  themeOf,
} from "@/lib/share-card";
import { Icon } from "./wrapped/Icon";

interface ShareSheetProps {
  /** The slide on screen, read to make the picture. */
  stage: HTMLElement;
  /** The page around it, for the slide's colors. */
  page: HTMLElement;
  chapterName: string;
  onClose: () => void;
}

const FOCUSABLE = "button:not([disabled]), a[href]";

const fileName = (chapter: string) =>
  `jellyfin-wrapped-${chapter.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;

// Like Spotify Wrapped's share sheet: a picture of the slide as a story or a square post,
// sent through the phone's own share sheet (Instagram, Messages...), saved or copied.
export function ShareSheet({
  stage,
  page,
  chapterName,
  onClose,
}: ShareSheetProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [format, setFormat] = useState<CardFormat>("story");
  // The last drawing, tagged with its shape so a stale one is never shown.
  const [drawn, setDrawn] = useState<{
    format: CardFormat;
    image?: { blob: Blob; url: string };
    error?: string;
  } | null>(null);
  const [status, setStatus] = useState("");
  const image = drawn?.format === format ? drawn.image : undefined;
  const error = drawn?.format === format ? drawn.error : undefined;

  useEffect(() => {
    sheetRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }, []);

  useEffect(() => {
    let live = true;
    let url: string | undefined;
    drawCard(readSlide(stage), themeOf(page), format, {
      label: chapterName,
      period: getCurrentTimeframe().name,
    })
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setDrawn({ format, image: { blob, url } });
      })
      .catch((caught: unknown) => {
        if (!live) return;
        setDrawn({
          format,
          error:
            caught instanceof Error
              ? caught.message
              : "Couldn't make the image.",
        });
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [stage, page, chapterName, format]);

  const file = image
    ? new File([image.blob], fileName(chapterName), { type: "image/png" })
    : null;
  const canShare =
    !!file &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] });
  const canCopy =
    typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: "My Jellyfin Wrapped" });
    } catch (caught) {
      // Closing the share sheet without picking anything is not an error.
      if (!(caught instanceof DOMException && caught.name === "AbortError"))
        setStatus("Sharing didn't work. Try saving the image instead.");
    }
  };

  const copy = async () => {
    if (!image) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": image.blob }),
      ]);
      setStatus("Copied. Paste it anywhere.");
    } catch {
      setStatus("Couldn't copy. Try saving the image instead.");
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Keys belong to the sheet while it is open, not to slide navigation.
    event.stopPropagation();
    if (event.key === "Escape") {
      onClose();
      return;
    }
    if (event.key !== "Tab" || !sheetRef.current) return;
    const items = Array.from(
      sheetRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
    );
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <div className="wp-scrim" onClick={onClose} aria-hidden="true" />
      <div
        ref={sheetRef}
        className="wp-sheet wp-share"
        role="dialog"
        aria-modal="true"
        aria-label="Share"
        onKeyDown={onKeyDown}
      >
        <div className="wp-sheet-head">
          <h2>Share</h2>
          <button
            type="button"
            className="wp-btn"
            aria-label="Close share"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="wp-seg" role="group" aria-label="Shape">
          {(["story", "square"] as const).map((f) => (
            <button
              key={f}
              type="button"
              className="wp-btn"
              aria-pressed={format === f}
              onClick={() => {
                setFormat(f);
                setStatus("");
              }}
            >
              {f === "story" ? "Story" : "Square"}
            </button>
          ))}
        </div>

        <div className={`wp-share-preview wp-share-${format}`}>
          {image ? (
            <img src={image.url} alt={`${chapterName} share image`} />
          ) : (
            <span>{error ?? "Making your image..."}</span>
          )}
        </div>

        <div className="wp-share-actions">
          {canShare && (
            <button
              type="button"
              className="wp-btn wp-primary"
              onClick={() => void share()}
            >
              <Icon name="share" />
              Share
            </button>
          )}
          {image && (
            <a
              className="wp-btn"
              href={image.url}
              download={fileName(chapterName)}
            >
              <Icon name="save" />
              Save image
            </a>
          )}
          {canCopy && image && (
            <button
              type="button"
              className="wp-btn"
              onClick={() => void copy()}
            >
              <Icon name="copy" />
              Copy image
            </button>
          )}
        </div>
        <p className="wp-share-status" role="status">
          {status}
        </p>
      </div>
    </>
  );
}
