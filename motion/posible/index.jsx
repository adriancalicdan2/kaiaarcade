import React from "react";
import {
  AbsoluteFill,
  Composition,
  Img,
  registerRoot,
  staticFile,
  useCurrentFrame,
} from "remotion";
import art from "../../public/game-art/posible/manifest.json";

const frames = 168;
const fps = 24;
const { cell, stage, overlays } = art;
const pixelStyle = { position: "absolute", imageRendering: "pixelated", maxWidth: "none" };

function Layer({ file, x, y, style }) {
  return <Img src={staticFile(file)} style={{ ...pixelStyle, left: Math.round(x), top: Math.round(y), ...style }} />;
}

function Stage({ frame }) {
  const phase = (frame / frames) * 2 * Math.PI;
  return (
    <>
      <Layer file={stage.sky} x={0} y={0} />
      {stage.clouds.map((cloud, index) => {
        const drift = index < 2 ? -30 * Math.sin(phase) : -64 * Math.sin(phase);
        return <Layer key={index} file={cloud.image} x={cloud.x + drift} y={cloud.y} />;
      })}
      <Layer file={stage.platforms.image} x={stage.platforms.x} y={stage.platforms.y} />
    </>
  );
}

// Each action starts and ends on the same ledge. The parabolic lift returns
// to zero on contact, so a pose change never shifts the feet through a tile.
function choreography(beat) {
  if (beat < 27 || beat >= 124) return { pose: "front", dx: 0, lift: 0 };
  if (beat < 36) return { pose: "profile-left", dx: 0, lift: 0 };
  if (beat < 54) {
    const t = (beat - 36) / 18;
    return { pose: "action-left", dx: -34 * t, lift: 4 * 34 * t * (1 - t) };
  }
  if (beat < 66) return { pose: "profile-left", dx: -34, lift: 0, flip: true };
  if (beat < 83) {
    const t = (beat - 66) / 17;
    return { pose: "action-left", dx: -34 * (1 - t), lift: 4 * 27 * t * (1 - t), flip: true };
  }
  if (beat < 99) return { pose: "front", dx: 0, lift: 0 };
  const t = (beat - 99) / 25;
  return { pose: "cheer-right", dx: 0, lift: 4 * 42 * t * (1 - t) };
}

function Character({ member, index, frame }) {
  const { dx, lift, pose, flip } = choreography(frame - index * 2);
  const ledge = stage.ledges.find(({ fromX, toX }) => member.startX >= fromX && member.startX < toX);
  const x = Math.round(member.startX + dx);
  const y = Math.round(ledge.y - lift);
  const column = art.poses.indexOf(pose);
  const idleScale = pose === "front" && Math.floor((frame + index * 3) / 12) % 2 === 1 ? 0.985 : 1;
  return (
    <>
      <div style={{
        position: "absolute", left: x - cell.pivotX, top: y - cell.pivotY,
        width: cell.width, height: cell.height, overflow: "hidden",
        transformOrigin: `${cell.pivotX}px ${cell.pivotY}px`,
        transform: `scale(${flip ? -1 : 1}, ${idleScale})`,
      }}>
        <Layer file={member.sheet} x={-column * cell.width} y={0} />
      </div>
      {pose === "cheer-right" && lift > 18 && (
        <Layer file={member.id === "coral" ? overlays.hearts : overlays.spark} x={x + 48} y={y - 151} />
      )}
    </>
  );
}

function Opening({ showTitle, showStart }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#088af9" }}>
      <Stage frame={frame} />
      {showTitle && <>
        <Layer file={overlays.logo} x={488} y={23} />
        <Layer file={overlays.title} x={88} y={92} />
      </>}
      {art.characters.map((member, index) => (
        <Character key={member.id} member={member} index={index} frame={frame} />
      ))}
      {showStart && <Layer file={overlays.start} x={429} y={499} style={{
        transform: `scale(${1 + 0.025 * Math.sin(2 * Math.PI * frame / 42)})`,
      }} />}
    </AbsoluteFill>
  );
}

function Root() {
  return <Composition id="PosibleOpening" component={Opening}
    width={art.canvas.width} height={art.canvas.height} fps={fps} durationInFrames={frames}
    defaultProps={{ showTitle: true, showStart: true }} />;
}

registerRoot(Root);
