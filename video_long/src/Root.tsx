import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { BottomShade, Background, Overlay, SceneProps, useFonts } from "./kit";
import { Globe } from "./scenes/Globe";
import { MapProj } from "./scenes/MapProj";
import { Bars } from "./scenes/Bars";
import { BigNumber } from "./scenes/BigNumber";
import { Blocks } from "./scenes/Blocks";
import { Shapes } from "./scenes/Shapes";
import { Timeline } from "./scenes/Timeline";
import { LineChart } from "./scenes/LineChart";
import { Diagram } from "./scenes/Diagram";
import { Typo } from "./scenes/Typo";

const REG: Record<string, React.FC<{ scene: SceneProps }>> = {
  globe: Globe, map: MapProj, bars: Bars, number: BigNumber, blocks: Blocks, shapes: Shapes, timeline: Timeline, chart: LineChart, diagram: Diagram, typo: Typo,
};

const SceneRouter: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  useFonts();
  const Comp = REG[scene.type];
  if (!Comp) throw new Error("неизвестный тип сцены: " + scene.type);
  return (
    <AbsoluteFill>
      <Background tint={scene.data?.tint} />
      <Comp scene={scene} />
      <BottomShade />
      <Overlay texts={scene.texts} chapter={scene.chapter} />
    </AbsoluteFill>
  );
};

export const Root: React.FC = () => (
  <Composition
    id="Scene"
    component={SceneRouter as any}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={90}
    defaultProps={{ scene: { id: "x", type: "typo", duration: 3, data: { mode: "hook", lines: [{ text: "Prova", at: 0.2 }] }, texts: [] } } as any}
    calculateMetadata={({ props }: any) => ({ durationInFrames: Math.max(2, Math.round(props.scene.duration * 30)) })}
  />
);
