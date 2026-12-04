"use client";

import { useEffect, useRef } from "react";
import { IMG } from "@/lib/image-manifest";

type Props = {
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
};

// Video logo — compressed H264 + VP9, no audio, loops, muted, playsInline.
// Poster fallback is the extracted video frame; inner <img> fallback for no-video browsers.
// Respects prefers-reduced-motion by pausing.
export function LogoVideo({
  width = 50,
  height = 48,
  className = "h-10 w-auto lg:h-12",
  priority = false,
}: Props) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      if (m.matches) {
        v.pause();
        v.removeAttribute("autoplay");
      } else {
        // ensure it plays if user hasn't requested reduced motion
        v.play().catch(() => {});
      }
    };
    apply();
    m.addEventListener?.("change", apply);
    return () => m.removeEventListener?.("change", apply);
  }, []);

  return (
    <video
      ref={ref}
      autoPlay
      loop
      muted
      playsInline
      preload={priority ? "auto" : "metadata"}
      poster="/images/logo-video-poster.jpg"
      width={width}
      height={height}
      className={className}
      aria-hidden="true"
      style={{ background: "transparent" }}
    >
      {/* Transparent VP9 (alpha) first — matches any background, then charcoal MP4 fallback */}
      <source src="/images/logo-video-alpha.webm" type='video/webm; codecs="vp9"' />
      <source src="/images/logo-video.mp4" type="video/mp4" />
      {/* Fallback for browsers without <video> */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={IMG.logo.src}
        alt=""
        width={width}
        height={height}
        className={className}
        loading={priority ? "eager" : "lazy"}
      />
    </video>
  );
}
