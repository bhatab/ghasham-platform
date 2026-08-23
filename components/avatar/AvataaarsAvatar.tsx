"use client";

import { useMemo } from "react";
import { Avatar, Style } from "@dicebear/core";
import definition from "@dicebear/styles/avataaars.json" with { type: "json" };

import { cn } from "@/lib/utils";
import { getAvataaarsRenderOptions, parseAvataaars } from "@/lib/avataaars";

const avataaarsStyle = new Style(definition);

export default function AvataaarsAvatar({
  avatar,
  alt = "",
  className,
  decorative = false,
}: {
  avatar?: string | null;
  alt?: string;
  className?: string;
  decorative?: boolean;
}) {
  const src = useMemo(() => {
    const config = parseAvataaars(avatar);
    if (!config) return "/avatar.svg";

    const svg = new Avatar(avataaarsStyle, getAvataaarsRenderOptions(config)).toString();
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }, [avatar]);

  return (
    // SVG is generated locally by DiceBear and embedded as a data URI. Using an
    // img keeps each avatar's internal SVG ids isolated when many previews are
    // visible in the customizer at the same time.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={decorative ? "" : alt}
      aria-hidden={decorative || undefined}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
