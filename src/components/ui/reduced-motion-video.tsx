"use client";

import { useEffect, useState } from "react";

type ReducedMotionVideoProps = {
  src: string;
  className?: string;
  disableAtMaxWidth?: number;
};

export default function ReducedMotionVideo({
  src,
  className,
  disableAtMaxWidth,
}: ReducedMotionVideoProps) {
  const [canAnimate, setCanAnimate] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactScreen = disableAtMaxWidth
      ? window.matchMedia(`(max-width: ${disableAtMaxWidth}px)`)
      : null;
    const update = () => {
      setCanAnimate(!reducedMotion.matches && !compactScreen?.matches);
    };

    update();
    reducedMotion.addEventListener("change", update);
    compactScreen?.addEventListener("change", update);
    return () => {
      reducedMotion.removeEventListener("change", update);
      compactScreen?.removeEventListener("change", update);
    };
  }, [disableAtMaxWidth]);

  if (failed) return null;

  return (
    <video
      aria-hidden="true"
      autoPlay={canAnimate}
      loop
      muted
      playsInline
      preload={canAnimate ? "auto" : "metadata"}
      onError={() => setFailed(true)}
      className={className}
    >
      <source src={src} type="video/mp4" />
    </video>
  );
}
