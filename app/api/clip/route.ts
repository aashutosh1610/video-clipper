import { NextRequest, NextResponse } from 'next/server';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import path from 'path';

import fs from 'fs'; // Import fs module

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { videoUrl, startTime, endTime, portrait, text, splitView, camCrop, screenCrop, title, brandName, live, logo } = body;

    console.log('DEBUG: API Request Received', { videoUrl, live, splitView, portrait, hasLogo: !!logo });

    if (!videoUrl || (startTime === undefined && !live) || (endTime === undefined && !live)) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // Prepare temp file for logo if exists
    let logoPath = '';
    if (logo) {
      try {
        const matches = logo.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          const mimeType = matches[1];
          const base64Data = matches[2];
          const buffer = Buffer.from(base64Data, 'base64');

          let extension = 'png';
          if (mimeType === 'svg+xml') extension = 'svg';
          else if (mimeType === 'jpeg' || mimeType === 'jpg') extension = 'jpg';
          else if (mimeType === 'gif') extension = 'gif';

          logoPath = path.join(process.cwd(), 'public', 'temp_logo_' + Date.now() + '.' + extension);
          fs.writeFileSync(logoPath, buffer);
        } else {
          // Fallback for simple base64 without header or unexpected format
          console.warn("Could not parse logo mime type, assuming PNG");
          const base64Data = logo.replace(/^data:image\/\w+;base64,/, "");
          const buffer = Buffer.from(base64Data, 'base64');
          logoPath = path.join(process.cwd(), 'public', 'temp_logo_' + Date.now() + '.png');
          fs.writeFileSync(logoPath, buffer);
        }
      } catch (e) {
        console.error("Failed to save logo:", e);
      }
    }

    // Prepare emojis (Download to temp)
    const processedEmojis: { path: string, x: number, y: number, scale: number }[] = [];
    if (body.emojis && Array.isArray(body.emojis)) {
      console.log(`DEBUG: Downloading ${body.emojis.length} emojis`);
      for (const [index, emoji] of body.emojis.entries()) {
        if (emoji.url) {
          try {
            const emojiPath = path.join(process.cwd(), 'public', `temp_emoji_${Date.now()}_${index}.gif`); // Assuming GIF/PNG

            // Simple fetch and write
            const res = await fetch(emoji.url);
            if (res.ok) {
              const arrayBuffer = await res.arrayBuffer();
              const buffer = Buffer.from(arrayBuffer);
              fs.writeFileSync(emojiPath, buffer);
              processedEmojis.push({
                path: emojiPath,
                x: emoji.x,
                y: emoji.y,
                scale: emoji.scale
              });
            } else {
              console.error(`Failed to download emoji: ${emoji.url}`);
            }
          } catch (e) {
            console.error("Error processing emoji:", e);
          }
        }
      }
    }

    let duration: number;
    if (live) {
      duration = body.duration || 30; // Use provided duration or default to 30s
    } else {
      duration = endTime - startTime;
    }

    if (duration <= 0) {
      return NextResponse.json({ error: 'Invalid duration' }, { status: 400 });
    }

    let validTitle = 'clip';
    if (title) {
      // Sanitize title: replace non-alphanumeric chars with dashes, condense dashes
      validTitle = title.replace(/[^a-zA-Z0-9]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
      if (!validTitle) validTitle = 'clip';
    }

    const filename = `${validTitle}-${Date.now()}.mp4`;
    const outputPath = path.join(process.cwd(), 'public', 'clips', filename);

    await new Promise((resolve, reject) => {
      console.log('DEBUG: Starting FFmpeg command construction');
      const command = ffmpeg(videoUrl);

      if (live) {
        console.log(`DEBUG: Configuring for Live Stream Clip (Duration: ${duration}s)`);
        // Seek from end of file/stream
        command.inputOptions([`-sseof -${duration}`]);
        command.outputOptions([`-t ${duration}`]);
      } else {
        command
          .setStartTime(startTime)
          .setDuration(duration);
      }

      // Add logo input if exists
      if (logoPath) {
        command.input(logoPath);
      }

      // Add Emoji inputs
      processedEmojis.forEach(e => {
        command.input(e.path);
      });

      command
        .output(outputPath)
        .on('start', (cmdLine) => {
          console.log('DEBUG: Spawned FFmpeg command:', cmdLine);
        })
        .on('end', () => {
          console.log('DEBUG: FFmpeg finished successfully');
          if (logoPath && fs.existsSync(logoPath)) fs.unlinkSync(logoPath); // Cleanup Logo
          // Cleanup Emojis
          processedEmojis.forEach(e => {
            if (fs.existsSync(e.path)) fs.unlinkSync(e.path);
          });
          resolve(true);
        })
        .on('stderr', (stderrLine) => {
          // console.log('FFmpeg stderr:', stderrLine); 
        })
        .on('error', (err, stdout, stderr) => {
          console.error('FFmpeg error:', err.message);
          console.error('FFmpeg stderr output:', stderr);
          if (logoPath && fs.existsSync(logoPath)) fs.unlinkSync(logoPath); // Cleanup
          processedEmojis.forEach(e => {
            if (fs.existsSync(e.path)) fs.unlinkSync(e.path);
          });
          reject(err);
        });

      const filters = [];
      let outputStream = '0:v'; // Wrapper to track current video stream

      if (splitView && camCrop && screenCrop) {
        console.log('DEBUG: Applying Split View Filters (30/70 Ratio)');
        // defined keys: x, y, w, h (normalized 0-1)
        const camW = `iw*${camCrop.w}`;
        const camH = `ih*${camCrop.h}`;
        const camX = `iw*${camCrop.x}`;
        const camY = `ih*${camCrop.y}`;

        const screenW = `iw*${screenCrop.w}`;
        const screenH = `ih*${screenCrop.h}`;
        const screenX = `iw*${screenCrop.x}`;
        const screenY = `ih*${screenCrop.y}`;

        filters.push(`[0:v]split=2[v1][v2]`);
        // Top (Cam): 30% of 1920 height = 576px
        filters.push(`[v1]crop=w=${camW}:h=${camH}:x=${camX}:y=${camY},scale=1080:576:force_original_aspect_ratio=increase,crop=1080:576[top]`);
        // Bottom (Game): 70% of 1920 height = 1344px
        filters.push(`[v2]crop=w=${screenW}:h=${screenH}:x=${screenX}:y=${screenY},scale=1080:1344:force_original_aspect_ratio=increase,crop=1080:1344[bottom]`);
        filters.push(`[top][bottom]vstack[base]`);
        outputStream = '[base]';

      } else if (splitView) {
        console.warn('DEBUG: Split View requested but missing crops!');
      } else if (portrait) {
        console.log('DEBUG: Applying Portrait Filter');
        if (screenCrop) {
          console.log('DEBUG: Using Custom Portrait Crop');
          const cropW = `iw*${screenCrop.w}`;
          const cropH = `ih*${screenCrop.h}`;
          const cropX = `iw*${screenCrop.x}`;
          const cropY = `ih*${screenCrop.y}`;
          // Scale cropped region to 1080x1920 (9:16)
          filters.push(`[0:v]crop=w=${cropW}:h=${cropH}:x=${cropX}:y=${cropY},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[base]`);
          outputStream = '[base]';
        } else {
          // Fallback: Center crop
          filters.push(`[0:v]crop=ih*(9/16):ih[base]`);
          outputStream = '[base]';
        }
      } else {
        // Standard Mode - just label the base stream for consistency if we add overlays
        filters.push(`[0:v]null[base]`);
        outputStream = '[base]';
      }

      // Track input index. 0 is video. 
      let inputIndex = 1;

      // Apply Logo Overlay if exists
      if (logoPath) {
        console.log('DEBUG: Applying Logo Overlay');
        filters.push(`[${inputIndex}:v]scale=150:-1[logo]`);
        const nextStream = `[outv_logo]`;
        filters.push(`${outputStream}[logo]overlay=main_w-overlay_w-20:20${nextStream}`);
        outputStream = nextStream;
        inputIndex++;
      }

      // Apply Emoji Overlays
      if (processedEmojis.length > 0) {
        console.log(`DEBUG: Applying ${processedEmojis.length} Emoji Overlays`);
        processedEmojis.forEach((emoji, i) => {
          const streamName = `emoji${i}`;
          // Base size 64px * scale
          const w = Math.round(64 * emoji.scale);
          const xInfo = `main_w*${emoji.x / 100}`;
          const yInfo = `main_h*${emoji.y / 100}`;

          filters.push(`[${inputIndex}:v]scale=${w}:-1[${streamName}]`);

          const nextStream = `[outv_emoji_${i}]`;
          filters.push(`${outputStream}[${streamName}]overlay=x=${xInfo}:y=${yInfo}${nextStream}`);
          outputStream = nextStream;
          inputIndex++;
        });
      }

      if (text && !splitView) { // Disable text for split view for now to simplify
        console.log('DEBUG: Applying Text Overlay');
        // Fallback to system font if local download fails repeatedly
        const fontPath = '/System/Library/Fonts/Helvetica.ttc';
        const sanitizedText = text.replace(/'/g, '').replace(/:/g, '\\:'); // Basic sanitization
        const nextStream = `[outv_text]`;
        filters.push(`${outputStream}drawtext=fontfile=${fontPath}:text='${sanitizedText}':fontcolor=white:fontsize=48:borderw=2:bordercolor=black:x=(w-text_w)/2:y=h-th-50${nextStream}`);
        outputStream = nextStream;
      }

      if (brandName) {
        console.log('DEBUG: Applying Brand Name Overlay');
        const fontPath = '/System/Library/Fonts/Helvetica.ttc';
        const sanitizedBrand = brandName.replace(/'/g, '').replace(/:/g, '\\:');
        const nextStream = `[outv_brand]`;
        // Top-right corner with some padding
        filters.push(`${outputStream}drawtext=fontfile=${fontPath}:text='${sanitizedBrand}':fontcolor=white@0.8:fontsize=24:borderw=1:bordercolor=black:x=w-text_w-20:y=20${nextStream}`);
        outputStream = nextStream;
      }

      console.log('DEBUG: Complex filter:', filters);

      // We must explicitly map the final output stream to the output file
      // fluent-ffmpeg's complexFilter(filters, map) maps the LAST filter's output if map is a string?
      // actually if we pass a map argument, it maps that label.
      // But we effectively want to map `outputStream`.
      // The issue is `outputStream` is a string like `[outv_brand]`.
      // We should strip brackets for the mapping argument if using the helper, 
      // or just use outputOptions -map using the bracketed version.

      // Let's use the helper but pass the label name without brackets if specific, 
      // OR just update the final filter to output [outv] always? 
      // No, dynamic is safer.

      // strip brackets for fluent-ffmpeg api if needed, strictly it takes the name.
      // Map the final video stream
      const finalMap = outputStream.replace(/[\[\]]/g, '');

      // We need to explicitly map the video stream AND the audio stream
      // If we don't map audio, complex filter usage often drops it.
      // 0:a is the audio from the first input (the video).

      command.complexFilter(filters, finalMap);

      // Explicitly map the audio from input 0
      command.outputOptions(['-map 0:a']);

      // WARN: Do NOT call videoFilters here as it conflicts with complexFilter for the same stream

      console.log('DEBUG: Running command');
      command.run();
    });

    return NextResponse.json({
      success: true,
      clipUrl: `/clips/${filename}`
    });

  } catch (error) {
    console.error('Clipping error:', error);
    return NextResponse.json({ error: 'Failed to create clip' }, { status: 500 });
  }
}
