import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

const videoUrl =
  "http://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
const camCrop = { x: 0.05, y: 0.05, w: 0.3, h: 0.25 };
const screenCrop = { x: 0.05, y: 0.35, w: 0.9, h: 0.6 };

const command = ffmpeg(videoUrl)
  .setStartTime(10)
  .setDuration(5)
  .output("debug-output.mp4");

const camW = `iw*${camCrop.w}`;
const camH = `ih*${camCrop.h}`;
const camX = `iw*${camCrop.x}`;
const camY = `ih*${camCrop.y}`;

const screenW = `iw*${screenCrop.w}`;
const screenH = `ih*${screenCrop.h}`;
const screenX = `iw*${screenCrop.x}`;
const screenY = `ih*${screenCrop.y}`;

command.complexFilter(
  [
    `[0:v]split=2[v1][v2]`,
    `[v1]crop=w=${camW}:h=${camH}:x=${camX}:y=${camY},scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[top]`,
    `[v2]crop=w=${screenW}:h=${screenH}:x=${screenX}:y=${screenY},scale=1080:960:force_original_aspect_ratio=increase,crop=1080:960[bottom]`,
    `[top][bottom]vstack[outv]`,
  ],
  "outv",
);

command
  .on("start", (cmdLine) =>
    console.log("Spawned Ffmpeg with command: " + cmdLine),
  )
  .on("error", (err) => console.error("Error:", err))
  .on("end", () => console.log("Processing finished !"))
  .run();
