import ReducedMotionVideo from "@/components/ui/reduced-motion-video";

export default function LandingCareerBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#08111f]">
      <ReducedMotionVideo
        src="/videos/career-intelligence-core.mp4"
        disableAtMaxWidth={767}
        className="absolute inset-0 h-full w-full object-cover object-center opacity-30"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#08111f]/95 via-[#08111f]/75 to-[#08111f]/45" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#08111f]/25 via-transparent to-[#08111f]" />
      <div className="landing-hero-grid absolute inset-0" />
      <div className="landing-ambient-orb absolute -right-24 top-12 h-72 w-72 rounded-full bg-[#4dd4df]/10 blur-3xl sm:h-96 sm:w-96" />
    </div>
  );
}
