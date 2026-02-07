import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";

import path from "path";

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

const HLS_URL = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"; // Big Buck Bunny HLS
const OUTPUT_FILE = path.join(
  process.cwd(),
  "public",
  "clips",
  "test-live-clip.mp4",
);

console.log("Testing Live Buffer Clip...");
console.log("URL:", HLS_URL);
console.log("Output:", OUTPUT_FILE);

// Attempt to clip the last 10 seconds
ffmpeg(HLS_URL)
  .inputOptions(["-sseof -10"]) // Seek to 10s from end
  .outputOptions(["-t 10"]) // Duration 10s
  .output(OUTPUT_FILE)
  .on("start", (cmd) => console.log("Spawned:", cmd))
  .on("error", (err) => console.error("Error:", err))
  .on("end", () => console.log("Success! Created test-live-clip.mp4"))
  .run();
