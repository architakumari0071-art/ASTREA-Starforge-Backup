import {
  splitTypographyProps,
  usePageTypography,
  type PageTypographyProps,
} from "./pageTypography";
import { LandingPageFrame, type LandingPageProps } from "./LandingPageFrame";
export { LandingPageFrame, applyBackgroundPresentation } from "./LandingPageFrame";
export type { LandingPageFrameProps, LandingPageProps } from "./LandingPageFrame";
import {
  KAGE_TYPOGRAPHY,
} from "./pageRecipes";

/**
 * KageLandingPage - Space Hackathon Adaptation
 * 
 * Preserves the authored ThreeUI interactive full-page document architecture,
 * navigation, scroll scenes, and local Three.js world, adapted specifically
 * for the Orbital Debris Breakup Risk Monitor space hackathon challenge.
 */
export function KageLandingPage(props: LandingPageProps & PageTypographyProps & { sourceUrl?: string }) {
  const [type, frame] = splitTypographyProps(props);
  const customization = usePageTypography(KAGE_TYPOGRAPHY, type);
  const sourceUrl = props.sourceUrl || "/landing-pages/space-debris.html";
  
  return (
    <LandingPageFrame
      {...frame}
      customization={customization}
      title="Astrea — Orbital Debris Breakup Risk Monitor"
      sourceUrl={sourceUrl}
    />
  );
}

export function SpaceDebrisLandingPage(props: LandingPageProps & PageTypographyProps) {
  return <KageLandingPage {...props} sourceUrl="/landing-pages/space-debris.html" />;
}
