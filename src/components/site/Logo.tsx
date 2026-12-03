type LogoProps = {
  width?: number;
  height?: number;
  className?: string;
  alt?: string;
  priority?: boolean;
};

/**
 * Video logo — uses /logo.mp4 (uploaded Logo.MP4) with muted autoplay loop.
 * Falls back to poster /images/logo-emblem.png while loading or if video fails.
 * Keep IMG.logo (png) for SEO / Open Graph — this is UI-only.
 */
export function LogoVideo({ width = 50, height = 48, className = "h-10 w-auto lg:h-12", alt = "" }: LogoProps) {
  return (
    <video
      src="/logo.mp4"
      poster="/images/logo-emblem.png"
      autoPlay
      loop
      muted
      playsInline
      preload="metadata"
      disablePictureInPicture
      aria-hidden={alt === "" ? true : undefined}
      aria-label={alt || undefined}
      width={width}
      height={height}
      className={`${className} object-contain`}
      style={{ background: "transparent" }}
    />
  );
}

export function LogoImage({ width = 50, height = 48, className = "h-10 w-auto lg:h-12", alt = "" }: LogoProps) {
  // Fallback static image (kept for places needing next/image optimization)
  // This is not used by default — prefer LogoVideo
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/images/logo-emblem.png" alt={alt} width={width} height={height} className={`${className} object-contain`} />
  );
}
