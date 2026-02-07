import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

const args = process.argv.slice(2);
const inputUrl = args[0];
const startTime = args[1]; // in seconds
const duration = args[2]; // in seconds
const outputFile = args[3] || "output.mp4";

if (!inputUrl || !startTime || !duration) {
  console.error(
    "Usage: node scripts/prototype-clip.js <input_url> <start_time> <duration> [output_file]",
  );
  process.exit(1);
}

console.log(
  `Clipping from ${inputUrl} starting at ${startTime}s for ${duration}s...`,
);

ffmpeg(inputUrl)
  .setStartTime(startTime)
  .setDuration(duration)
  .output(outputFile)
  .on("end", function () {
    console.log("Clipping finished successfully");
  })
  .on("error", function (err) {
    console.error("Error:", err);
  })
  .run();
