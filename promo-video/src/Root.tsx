import React from "react";
import { Composition } from "remotion";
import { MainPromo } from "./MainPromo";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="MainPromo"
        component={MainPromo}
        durationInFrames={900}
        fps={30}
        width={1920}
        height={1080}
      />
    </>
  );
};
