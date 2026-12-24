import React from "react";
import { AbsoluteFill, Composition } from "remotion";
import { Alive, BottomShade, Background, Overlay, SceneProps, useFonts } from "./kit";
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

// сила медленной «камеры» по типу сцены: у карт и глобусов своя камера, у остальных экран без неё стоял бы неподвижно
const ALIVE: Record<string, number> = { number: 1, diagram: 1, timeline: 1, bars: 0.6, blocks: 0.6, shapes: 0.6, chart: 1, typo: 0.6 };

const SceneRouter: React.FC<{ scene: SceneProps }> = ({ scene }) => {
  useFonts();
  const Comp = REG[scene.type];
  if (!Comp) throw new Error("неизвестный тип сцены: " + scene.type);
  const k = ALIVE[scene.type] ?? 0;
  return (
    <AbsoluteFill>
      <Background tint={scene.data?.tint} lite={k === 0} />
      {k > 0 ? <Alive k={k} duration={scene.duration}><Comp scene={scene} /></Alive> : <Comp scene={scene} />}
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
