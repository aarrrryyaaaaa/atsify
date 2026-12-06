import { Composition } from 'remotion';
import { AtsifyPromo } from './AtsifyPromo';
import manifest from './vo-manifest.json';

export const RemotionRoot = () => {
  return (
    <>
      <Composition
        id="AtsifyPromoLandscape"
        component={AtsifyPromo}
        durationInFrames={manifest.totalFrames}
        fps={manifest.fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="AtsifyPromoVertical"
        component={AtsifyPromo}
        durationInFrames={manifest.totalFrames}
        fps={manifest.fps}
        width={1080}
        height={1920}
      />
    </>
  );
};
