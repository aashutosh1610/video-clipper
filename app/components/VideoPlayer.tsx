"use client";
/* eslint-disable @next/next/no-img-element */

import { RefObject, useState, useEffect } from "react";
import { Rnd } from "react-rnd";

type CropBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type Emoji = {
  id: string;
  url: string;
  x: number;
  y: number;
  scale: number;
};

interface VideoPlayerProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  playerRef: RefObject<HTMLDivElement | null>;
  videoUrl: string;
  mode: "standard" | "portrait" | "split";
  logoUrl: string | null;
  overlayText: string;
  brandName: string;
  portraitCrop: CropBox;
  setPortraitCrop: (crop: CropBox) => void;
  camCrop: CropBox;
  setCamCrop: (crop: CropBox) => void;
  screenCrop: CropBox;
  setScreenCrop: (crop: CropBox) => void;
  emojis: Emoji[];
  updateEmoji: (id: string, updates: Partial<Emoji>) => void;
  removeEmoji: (id: string) => void;
  onLoadedMetadata: () => void;
}

export default function VideoPlayer({
  videoRef,
  playerRef,
  videoUrl,
  mode,
  logoUrl,
  overlayText,
  brandName,
  portraitCrop,
  setPortraitCrop,
  camCrop,
  setCamCrop,
  screenCrop,
  setScreenCrop,
  emojis,
  updateEmoji,
  removeEmoji,
  onLoadedMetadata,
}: VideoPlayerProps) {
  // State to store dimensions to avoid accessing ref.current during render
  const [playerDims, setPlayerDims] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!playerRef.current) return;

    const updateDims = () => {
      if (playerRef.current) {
        setPlayerDims({
          width: playerRef.current.offsetWidth,
          height: playerRef.current.offsetHeight,
        });
      }
    };

    updateDims();
    window.addEventListener("resize", updateDims);
    const observer = new ResizeObserver(updateDims);
    observer.observe(playerRef.current);

    return () => {
      window.removeEventListener("resize", updateDims);
      observer.disconnect();
    };
  }, [playerRef]);

  // Use playerDims instead of playerRef.current.offset*
  // If dims are 0, use 1 to avoid division by zero or weirdness, but Rnd handles it.
  const parentWidth = playerDims.width || 1;
  const parentHeight = playerDims.height || 1;

  return (
    <div
      ref={playerRef}
      className="relative aspect-video bg-black rounded-2xl overflow-hidden shadow-[0_0_30px_rgba(0,0,0,0.5)] border border-white/10 ring-1 ring-white/5 group"
    >
      <video
        ref={videoRef}
        src={videoUrl}
        controls
        onLoadedMetadata={onLoadedMetadata}
        className="w-full h-full object-contain"
        crossOrigin="anonymous"
      />

      {/* Logo Overlay Preview */}
      {logoUrl && (
        <div className="absolute top-4 right-4 z-20 w-16 h-16 pointer-events-none filter drop-shadow-lg">
          <img
            src={logoUrl}
            alt="Logo"
            className="w-full h-full object-contain"
            width={100}
            height={100}
          />
        </div>
      )}

      {/* Draggable Portrait Crop Box */}
      {mode === "portrait" && (
        <Rnd
          size={{
            width: (portraitCrop.width / 100) * parentWidth,
            height: (portraitCrop.height / 100) * parentHeight,
          }}
          position={{
            x: (portraitCrop.x / 100) * parentWidth,
            y: (portraitCrop.y / 100) * parentHeight,
          }}
          onDragStop={(e, d) => {
            setPortraitCrop({
              ...portraitCrop,
              x: (d.x / parentWidth) * 100,
              y: (d.y / parentHeight) * 100,
            });
          }}
          onResizeStop={(e, direction, ref, delta, position) => {
            setPortraitCrop({
              width: (parseFloat(ref.style.width) / parentWidth) * 100,
              height: (parseFloat(ref.style.height) / parentHeight) * 100,
              x: (position.x / parentWidth) * 100,
              y: (position.y / parentHeight) * 100,
            });
          }}
          bounds="parent"
          lockAspectRatio={9 / 16}
          minWidth={50}
          minHeight={89}
          className="border-2 border-[#00ffa3] bg-[#00ffa3]/10 z-10 flex items-center justify-center group/crop shadow-[0_0_15px_rgba(0,255,163,0.3)]"
        >
          <span className="text-[#00ffa3] text-xs font-bold uppercase tracking-wider bg-black/80 backdrop-blur px-2 py-1 rounded opacity-0 group-hover/crop:opacity-100 transition-opacity">
            9:16 Crop
          </span>
        </Rnd>
      )}

      {/* Split View Overlays */}
      {mode === "split" && (
        <>
          {/* Face Cam Box */}
          <Rnd
            size={{
              width: (camCrop.width / 100) * parentWidth,
              height: (camCrop.height / 100) * parentHeight,
            }}
            position={{
              x: (camCrop.x / 100) * parentWidth,
              y: (camCrop.y / 100) * parentHeight,
            }}
            onDragStop={(e, d) => {
              setCamCrop({
                ...camCrop,
                x: (d.x / parentWidth) * 100,
                y: (d.y / parentHeight) * 100,
              });
            }}
            onResizeStop={(e, direction, ref, delta, position) => {
              setCamCrop({
                width: (parseFloat(ref.style.width) / parentWidth) * 100,
                height: (parseFloat(ref.style.height) / parentHeight) * 100,
                x: (position.x / parentWidth) * 100,
                y: (position.y / parentHeight) * 100,
              });
            }}
            bounds="parent"
            className="border-2 border-[#00ffa3] bg-[#00ffa3]/20 z-10 font-bold text-[#00ffa3] text-xs flex items-start justify-start p-1 uppercase tracking-wider shadow-[0_0_10px_rgba(0,255,163,0.2)]"
          >
            Face Cam
          </Rnd>

          {/* Gameplay Box */}
          <Rnd
            size={{
              width: (screenCrop.width / 100) * parentWidth,
              height: (screenCrop.height / 100) * parentHeight,
            }}
            position={{
              x: (screenCrop.x / 100) * parentWidth,
              y: (screenCrop.y / 100) * parentHeight,
            }}
            onDragStop={(e, d) => {
              setScreenCrop({
                ...screenCrop,
                x: (d.x / parentWidth) * 100,
                y: (d.y / parentHeight) * 100,
              });
            }}
            onResizeStop={(e, direction, ref, delta, position) => {
              setScreenCrop({
                width: (parseFloat(ref.style.width) / parentWidth) * 100,
                height: (parseFloat(ref.style.height) / parentHeight) * 100,
                x: (position.x / parentWidth) * 100,
                y: (position.y / parentHeight) * 100,
              });
            }}
            bounds="parent"
            className="border-2 border-[#00f0ff] bg-[#00f0ff]/20 z-10 font-bold text-[#00f0ff] text-xs flex items-start justify-start p-1 uppercase tracking-wider shadow-[0_0_10px_rgba(0,240,255,0.2)]"
          >
            Gameplay
          </Rnd>
        </>
      )}

      {/* Text Overlay */}
      {overlayText && (
        <div className="absolute inset-x-0 bottom-[10%] text-center pointer-events-none z-20">
          <span
            className="text-white text-2xl font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] px-4 py-2 bg-black/40 backdrop-blur-sm rounded-lg inline-block"
            style={{ fontFamily: "sans-serif" }}
          >
            {overlayText}
          </span>
        </div>
      )}

      {/* Brand Overlay */}
      {brandName && (
        <div className="absolute top-4 right-4 pointer-events-none z-20">
          <span
            className="text-white/90 text-sm font-semibold drop-shadow-md tracking-wide px-2 py-1 bg-black/20 rounded backdrop-blur-sm"
            style={{ fontFamily: "sans-serif" }}
          >
            {brandName}
          </span>
        </div>
      )}

      {/* Emojis (Standard Mode) */}
      {mode === "standard" &&
        emojis.map((emoji) => (
          <Rnd
            key={emoji.id}
            size={{ width: 64 * emoji.scale, height: 64 * emoji.scale }}
            position={{
              x: (emoji.x / 100) * parentWidth,
              y: (emoji.y / 100) * parentHeight,
            }}
            onDragStop={(e, d) => {
              updateEmoji(emoji.id, {
                x: (d.x / parentWidth) * 100,
                y: (d.y / parentHeight) * 100,
              });
            }}
            onResizeStop={(e, direction, ref) => {
              const newWidth = parseFloat(ref.style.width);
              const newScale = newWidth / 64;
              updateEmoji(emoji.id, {
                scale: newScale,
              });
            }}
            bounds="parent"
            className="z-30 group/emoji"
            enableResizing={{ bottomRight: true }}
            lockAspectRatio={true}
          >
            <div className="relative w-full h-full">
              <img
                src={emoji.url}
                alt="Emoji"
                className="w-full h-full object-contain drop-shadow-lg"
                draggable={false}
                width={64}
                height={64}
              />
              <button
                onClick={() => removeEmoji(emoji.id)}
                className="absolute -top-2 -right-2 bg-red-500 hover:bg-red-400 text-white rounded-full p-0.5 w-6 h-6 flex items-center justify-center text-xs opacity-0 group-hover/emoji:opacity-100 transition-all shadow-lg"
              >
                ×
              </button>
            </div>
          </Rnd>
        ))}
    </div>
  );
}
