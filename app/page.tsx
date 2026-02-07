"use client";

import { useState, useRef, useEffect } from "react";
import Slider from "rc-slider";
import { Rnd } from "react-rnd";
import Image from "next/image";

type Clip = {
  filename: string;
  url: string;
  createdAt: string;
};

type CropBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export default function Home() {
  const [sourceMode, setSourceMode] = useState<"vod" | "live">("vod");
  const [videoUrl, setVideoUrl] = useState(
    "http://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
  );
  const [liveUrl, setLiveUrl] = useState(
    "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  );
  const [startTime, setStartTime] = useState(10);
  const [endTime, setEndTime] = useState(20);
  const [duration, setDuration] = useState(0);
  const [mode, setMode] = useState<"standard" | "portrait" | "split">(
    "standard",
  );
  const [overlayText, setOverlayText] = useState("");
  const [clipTitle, setClipTitle] = useState("");
  const [brandName, setBrandName] = useState("");
  const [processing, setProcessing] = useState(false);
  const [clipUrl, setClipUrl] = useState<string | null>(null);
  const [clips, setClips] = useState<Clip[]>([]);

  // Crop Boxes for Split View (in percentages 0-100 relative to player container)
  const [camCrop, setCamCrop] = useState<CropBox>({
    x: 5,
    y: 5,
    width: 30,
    height: 25,
  });
  const [screenCrop, setScreenCrop] = useState<CropBox>({
    x: 5,
    y: 35,
    width: 90,
    height: 60,
  });

  const [liveDuration, setLiveDuration] = useState(30); // Default 30s
  const [portraitCrop, setPortraitCrop] = useState<CropBox>({
    x: 25,
    y: 10,
    width: 25, // ~9:16 aspect ratio relative to 16:9 container requires math, but let's start with a safe default
    height: 80,
  });

  const [emojis, setEmojis] = useState<
    { id: string; url: string; x: number; y: number; scale: number }[]
  >([]);

  const addEmoji = () => {
    // For Demo: Alternating emojis. In real app, open a picker.
    const sampleEmojis = [
      "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif", // Fire
      "https://fonts.gstatic.com/s/e/notoemoji/latest/1f602/512.gif", // Joy
      "https://fonts.gstatic.com/s/e/notoemoji/latest/1f4af/512.gif", // 100
    ];
    const randomEmoji =
      sampleEmojis[Math.floor(Math.random() * sampleEmojis.length)];

    setEmojis((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        url: randomEmoji,
        x: 40, // Center-ish
        y: 40,
        scale: 1,
      },
    ]);
  };

  const updateEmoji = (id: string, updates: Partial<(typeof emojis)[0]>) => {
    setEmojis((prev) =>
      prev.map((e) => (e.id === id ? { ...e, ...updates } : e)),
    );
  };

  const removeEmoji = (id: string) => {
    setEmojis((prev) => prev.filter((e) => e.id !== id));
  };

  const videoRef = useRef<HTMLVideoElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchClips();

    // Force re-render on window resize to update Rnd pixel calculations
    const handleResize = () => setPortraitCrop((prev) => ({ ...prev }));
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const fetchClips = async () => {
    try {
      const res = await fetch("/api/clips");
      const data = await res.json();
      if (data.clips) {
        setClips(data.clips);
      }
    } catch (error) {
      console.error("Failed to fetch clips:", error);
    }
  };

  const handleClip = async () => {
    setProcessing(true);
    setClipUrl(null);
    try {
      const payload: any = {
        videoUrl: sourceMode === "live" ? liveUrl : videoUrl,
        startTime,
        endTime,
        text: overlayText,
        title: clipTitle,
        brandName: brandName,
        logo: logoFile,
        live: sourceMode === "live",
        duration: sourceMode === "live" ? liveDuration : undefined,
        emojis: mode === "standard" ? emojis : [],
      };

      if (mode === "portrait") {
        payload.portrait = true;
        // Use custom portrait crop if available
        payload.screenCrop = {
          x: portraitCrop.x / 100,
          y: portraitCrop.y / 100,
          w: portraitCrop.width / 100,
          h: portraitCrop.height / 100,
        };
      } else if (mode === "split") {
        payload.splitView = true;
        // Convert percentages to decimals (0-1)
        payload.camCrop = {
          x: camCrop.x / 100,
          y: camCrop.y / 100,
          w: camCrop.width / 100,
          h: camCrop.height / 100,
        };
        payload.screenCrop = {
          x: screenCrop.x / 100,
          y: screenCrop.y / 100,
          w: screenCrop.width / 100,
          h: screenCrop.height / 100,
        };
      }

      const res = await fetch("/api/clip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setClipUrl(data.clipUrl);
        setClipTitle(""); // Reset title after successful clip
        fetchClips(); // Refresh list
      } else {
        alert("Error creating clip: " + data.error);
      }
    } catch (err) {
      console.error(err);
      alert("Failed to create clip");
    } finally {
      setProcessing(false);
    }
  };

  const handleShare = async (clip: Clip) => {
    const title = clip.filename.replace(".mp4", "");
    const text = `Check out my clip: ${title}`;

    // 1. Try native sharing (mobile/modern browsers)
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Twitch Style Clip",
          text: text,
          url: window.location.origin + clip.url,
        });
        return;
      } catch (err) {
        console.warn("Native share failed:", err);
      }
    }

    // 2. Fallback: Copy link or open Twitter
    // Since we are local, we can't really "share" a localhost URL effectively,
    // but we can simulate the intent.
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(twitterUrl, "_blank");
  };

  const handleDeleteClip = async (filename: string) => {
    if (!confirm(`Are you sure you want to delete "${filename}"?`)) return;

    try {
      const res = await fetch("/api/clips", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename }),
      });
      const data = await res.json();
      if (data.success) {
        fetchClips(); // Refresh list
      } else {
        alert("Error deleting clip: " + data.error);
      }
    } catch (err) {
      console.error("Failed to delete clip:", err);
      alert("Failed to delete clip");
    }
  };

  const handleSliderChange = (value: number | number[]) => {
    if (Array.isArray(value)) {
      setStartTime(value[0]);
      setEndTime(value[1]);
      if (videoRef.current) {
        videoRef.current.currentTime = value[0];
      }
    }
  };

  const handleMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<string | null>(null); // Base64 for API

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setLogoUrl(url);

      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoFile(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="min-h-screen bg-[#0e0e10] text-[#efeff1] p-8 font-sans selection:bg-purple-500/30">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top,var(--tw-gradient-stops))] from-purple-900/20 via-[#0e0e10] to-[#0e0e10] pointer-events-none -z-10" />

      <div className="max-w-6xl mx-auto space-y-12 relative z-0">
        <div className="flex justify-between items-end border-b border-white/10 pb-6">
          <div>
            <h1 className="text-4xl font-extrabold tracking-tight mb-2">
              <span className="bg-linear-to-r from-[#9146FF] to-[#bf94ff] bg-clip-text text-transparent drop-shadow-[0_0_15px_rgba(145,70,255,0.4)]">
                Video Clipper
              </span>
              {/* <span className="text-white/20 ml-3 text-2xl font-light">
                Pro
              </span> */}
            </h1>
            <p className="text-gray-400 text-sm">
              Create viral clips in seconds. Streamlined & Powerful.
            </p>
          </div>
          {/* <div className="text-gray-500 text-xs font-mono border border-white/10 px-3 py-1 rounded-full bg-white/5">
            v0.9.0 • Beta
          </div> */}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Player & Timeline */}
          <div className="lg:col-span-2 space-y-6">
            {/* Video Player */}
            {/* Video Player */}
            <div
              ref={playerRef}
              className="relative aspect-video bg-black rounded-2xl overflow-hidden shadow-[0_0_30px_rgba(0,0,0,0.5)] border border-white/10 ring-1 ring-white/5 group"
            >
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                onLoadedMetadata={handleMetadata}
                className="w-full h-full object-contain"
              />

              {/* ... (Keep inner overlays same, just ensuring container is styled) ... */}
              {/* Note: In a real edit I'd preserve inner content, but here I need to be careful not to delete it if I replace the whole block. 
                  I will target the wrapper div opening tag mostly.
              */}

              {/* Logo Overlay Preview */}
              {logoUrl && (
                <div className="absolute top-4 right-4 z-20 w-16 h-16 pointer-events-none filter drop-shadow-lg">
                  <Image
                    src={logoUrl}
                    alt="Logo"
                    className="w-full h-full object-contain"
                    width={100}
                    height={100}
                  />
                </div>
              )}

              {/* Draggable Portrait Crop Box */}
              {mode === "portrait" && playerRef.current && (
                <Rnd
                  // ... keep logic ...
                  size={{
                    width:
                      (portraitCrop.width / 100) *
                      playerRef.current.offsetWidth,
                    height:
                      (portraitCrop.height / 100) *
                      playerRef.current.offsetHeight,
                  }}
                  position={{
                    x: (portraitCrop.x / 100) * playerRef.current.offsetWidth,
                    y: (portraitCrop.y / 100) * playerRef.current.offsetHeight,
                  }}
                  onDragStop={(e, d) => {
                    const parentWidth = playerRef.current?.offsetWidth || 1;
                    const parentHeight = playerRef.current?.offsetHeight || 1;
                    setPortraitCrop((prev) => ({
                      ...prev,
                      x: (d.x / parentWidth) * 100,
                      y: (d.y / parentHeight) * 100,
                    }));
                  }}
                  onResizeStop={(e, direction, ref, delta, position) => {
                    const parentWidth = playerRef.current?.offsetWidth || 1;
                    const parentHeight = playerRef.current?.offsetHeight || 1;
                    setPortraitCrop({
                      width: (parseFloat(ref.style.width) / parentWidth) * 100,
                      height:
                        (parseFloat(ref.style.height) / parentHeight) * 100,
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
              {mode === "split" && playerRef.current && (
                <>
                  {/* Face Cam Box */}
                  <Rnd
                    // ... keep logic ...
                    size={{
                      width:
                        (camCrop.width / 100) * playerRef.current.offsetWidth,
                      height:
                        (camCrop.height / 100) * playerRef.current.offsetHeight,
                    }}
                    position={{
                      x: (camCrop.x / 100) * playerRef.current.offsetWidth,
                      y: (camCrop.y / 100) * playerRef.current.offsetHeight,
                    }}
                    onDragStop={(e, d) => {
                      const parentWidth = playerRef.current?.offsetWidth || 1;
                      const parentHeight = playerRef.current?.offsetHeight || 1;
                      setCamCrop((prev) => ({
                        ...prev,
                        x: (d.x / parentWidth) * 100,
                        y: (d.y / parentHeight) * 100,
                      }));
                    }}
                    onResizeStop={(e, direction, ref, delta, position) => {
                      const parentWidth = playerRef.current?.offsetWidth || 1;
                      const parentHeight = playerRef.current?.offsetHeight || 1;
                      setCamCrop({
                        width:
                          (parseFloat(ref.style.width) / parentWidth) * 100,
                        height:
                          (parseFloat(ref.style.height) / parentHeight) * 100,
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
                    // ... keep logic ...
                    size={{
                      width:
                        (screenCrop.width / 100) *
                        playerRef.current.offsetWidth,
                      height:
                        (screenCrop.height / 100) *
                        playerRef.current.offsetHeight,
                    }}
                    position={{
                      x: (screenCrop.x / 100) * playerRef.current.offsetWidth,
                      y: (screenCrop.y / 100) * playerRef.current.offsetHeight,
                    }}
                    onDragStop={(e, d) => {
                      const parentWidth = playerRef.current?.offsetWidth || 1;
                      const parentHeight = playerRef.current?.offsetHeight || 1;
                      setScreenCrop((prev) => ({
                        ...prev,
                        x: (d.x / parentWidth) * 100,
                        y: (d.y / parentHeight) * 100,
                      }));
                    }}
                    onResizeStop={(e, direction, ref, delta, position) => {
                      const parentWidth = playerRef.current?.offsetWidth || 1;
                      const parentHeight = playerRef.current?.offsetHeight || 1;
                      setScreenCrop({
                        width:
                          (parseFloat(ref.style.width) / parentWidth) * 100,
                        height:
                          (parseFloat(ref.style.height) / parentHeight) * 100,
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

              {/* ... (Keep text/brand overlays) ... */}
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
                    // ... same logic ...
                    size={{ width: 64 * emoji.scale, height: 64 * emoji.scale }}
                    position={{
                      x:
                        (emoji.x / 100) * (playerRef.current?.offsetWidth || 0),
                      y:
                        (emoji.y / 100) *
                        (playerRef.current?.offsetHeight || 0),
                    }}
                    onDragStop={(e, d) => {
                      const parentWidth = playerRef.current?.offsetWidth || 1;
                      const parentHeight = playerRef.current?.offsetHeight || 1;
                      updateEmoji(emoji.id, {
                        x: (d.x / parentWidth) * 100,
                        y: (d.y / parentHeight) * 100,
                      });
                    }}
                    onResizeStop={(e, direction, ref, delta, position) => {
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
                      <Image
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

            {/* Visual Timeline */}
            <div className="bg-[#18181b] p-6 rounded-2xl border border-white/5 space-y-4 shadow-lg">
              <div className="flex justify-between text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
                <span>Start: {startTime.toFixed(1)}s</span>
                <span>End: {endTime.toFixed(1)}s</span>
              </div>
              <div className="px-2">
                <Slider
                  range
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={[startTime, endTime]}
                  onChange={handleSliderChange}
                  styles={{
                    track: { backgroundColor: "#9146FF", height: 6 },
                    handle: {
                      borderColor: "#9146FF",
                      backgroundColor: "#fff",
                      height: 20,
                      width: 20,
                      marginTop: -7,
                      boxShadow: "0 0 10px rgba(145, 70, 255, 0.5)",
                    },
                    rail: { backgroundColor: "#29292e", height: 6 },
                  }}
                />
              </div>
              <div className="flex justify-between text-xs text-gray-500 mt-1 font-mono">
                <span>00:00</span>
                <span>{duration ? duration.toFixed(1) : "Loading..."}s</span>
              </div>
            </div>
          </div>

          {/* Right Column: Controls */}
          <div className="space-y-6">
            <div className="bg-[#18181b] p-6 rounded-2xl border border-white/5 space-y-5 shadow-xl backdrop-blur-sm">
              <h2 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                <span className="w-1 h-5 bg-[#9146FF] rounded-full"></span>
                Settings
              </h2>

              {/* Source Mode Toggle */}
              <div className="bg-[#0e0e10] p-1.5 rounded-xl flex shadow-inner">
                <button
                  onClick={() => setSourceMode("vod")}
                  className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all duration-300 ${sourceMode === "vod" ? "bg-[#9146FF] text-white shadow-lg shadow-purple-900/50" : "text-gray-500 hover:text-white"}`}
                >
                  VOD File
                </button>
                <button
                  onClick={() => setSourceMode("live")}
                  className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider rounded-lg transition-all duration-300 ${sourceMode === "live" ? "bg-[#ff4f4d] text-white shadow-lg shadow-red-900/50" : "text-gray-500 hover:text-white"}`}
                >
                  Live Stream
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wide">
                  {sourceMode === "vod" ? "Video URL" : "HLS Stream URL"}
                </label>
                <input
                  type="text"
                  value={sourceMode === "vod" ? videoUrl : liveUrl}
                  onChange={(e) =>
                    sourceMode === "vod"
                      ? setVideoUrl(e.target.value)
                      : setLiveUrl(e.target.value)
                  }
                  className="w-full bg-[#29292e] border border-transparent focus:border-[#9146FF] rounded-lg px-4 py-3 text-sm text-white placeholder-gray-500 outline-none transition-all focus:ring-2 focus:ring-[#9146FF]/20"
                  placeholder="https://..."
                />
              </div>

              {/* Live Duration Slider */}
              {sourceMode === "live" && (
                <div className="text-gray-300 bg-[#29292e] border border-white/5 p-4 rounded-xl">
                  <div className="flex justify-between text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">
                    <span>Buffer Capture Window</span>
                    <span className="text-[#ff4f4d] font-mono">
                      {liveDuration}s
                    </span>
                  </div>
                  <Slider
                    min={10}
                    max={60}
                    value={liveDuration}
                    onChange={(val) => setLiveDuration(val as number)}
                    styles={{
                      track: {
                        backgroundColor: "#ff4f4d",
                        height: 6,
                        borderRadius: 3,
                      },
                      handle: {
                        borderColor: "#ff4f4d",
                        backgroundColor: "#fff",
                        opacity: 1,
                        height: 18,
                        width: 18,
                        marginTop: -6,
                        boxShadow: "0 0 10px rgba(255, 79, 77, 0.5)",
                      },
                      rail: {
                        backgroundColor: "#18181b",
                        height: 6,
                        borderRadius: 3,
                      },
                    }}
                  />
                  <p className="text-[10px] text-gray-500 mt-2 font-medium">
                    Captures the path <strong>{liveDuration} seconds</strong> of
                    the live stream. A short buffer ensures stability.
                  </p>
                </div>
              )}

              {/* Mode Selection */}
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wide">
                  Layout Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "standard", label: "Std 16:9", icon: "📺" },
                    { id: "portrait", label: "Portrait 9:16", icon: "📱" },
                    { id: "split", label: "Split View", icon: "🌗" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setMode(m.id as any)}
                      className={`flex flex-col items-center justify-center p-3 rounded-xl border transition-all duration-200 ${
                        mode === m.id
                          ? "bg-[#9146FF]/10 border-[#9146FF] text-[#9146FF]"
                          : "bg-[#29292e] border-transparent text-gray-400 hover:bg-[#29292e]/80 hover:text-white"
                      }`}
                    >
                      <span className="text-lg mb-1">{m.icon}</span>
                      <span className="text-[10px] font-bold uppercase tracking-wide">
                        {m.label}
                      </span>
                    </button>
                  ))}
                </div>
                {mode === "standard" && (
                  <button
                    onClick={addEmoji}
                    className="w-full py-2.5 bg-[#29292e] hover:bg-[#3d3d44] text-gray-300 text-xs font-bold uppercase tracking-wider rounded-lg mt-3 flex items-center justify-center gap-2 transition-all border border-dashed border-gray-600 hover:border-gray-500"
                  >
                    <span>➕ Add Sticker / Emoji</span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wide">
                  Channel Branding
                </label>
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="@ChannelName"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    className="w-full bg-[#29292e] border border-transparent focus:border-[#9146FF] rounded-lg px-4 py-3 text-sm text-white placeholder-gray-500 outline-none transition-all focus:ring-2 focus:ring-[#9146FF]/20"
                  />

                  <div className="relative group overflow-hidden rounded-lg">
                    <input
                      type="file"
                      id="logo-upload"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="logo-upload"
                      className="flex items-center justify-center w-full py-3 px-4 bg-[#29292e] hover:bg-[#3d3d44] border border-gray-700 hover:border-gray-500 border-dashed rounded-lg cursor-pointer transition-all gap-2"
                    >
                      <span className="text-gray-400 text-xs font-bold uppercase tracking-wider group-hover:text-white">
                        {logoFile
                          ? "✅ Logo Uploaded (Click to change)"
                          : "📤 Upload Logo Image"}
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wide">
                  Overlay Text (Bottom)
                </label>
                <input
                  type="text"
                  placeholder="e.g. EPIC WIN!!"
                  value={overlayText}
                  onChange={(e) => setOverlayText(e.target.value)}
                  className="w-full bg-[#29292e] border border-transparent focus:border-[#9146FF] rounded-lg px-4 py-3 text-sm text-white placeholder-gray-500 outline-none transition-all focus:ring-2 focus:ring-[#9146FF]/20"
                />
              </div>

              <div className="pt-4 border-t border-white/5">
                <label className="block text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wide">
                  Clip Title
                </label>
                <input
                  type="text"
                  value={clipTitle}
                  onChange={(e) => setClipTitle(e.target.value)}
                  className="w-full bg-[#29292e] border border-transparent focus:border-[#9146FF] rounded-lg px-4 py-3 text-sm text-white placeholder-gray-500 outline-none transition-all focus:ring-2 focus:ring-[#9146FF]/20 mb-4"
                  placeholder="My Awesome Clip"
                />

                <button
                  onClick={handleClip}
                  disabled={processing}
                  className={`w-full py-4 rounded-xl font-bold text-sm uppercase tracking-widest transition-all transform hover:scale-[1.02] shadow-xl ${
                    processing
                      ? "bg-gray-600 cursor-not-allowed"
                      : sourceMode === "live"
                        ? "bg-gradient-to-r from-[#ff4f4d] to-red-600 hover:to-red-500 shadow-red-900/40"
                        : "bg-gradient-to-r from-[#9146FF] to-[#772CE8] hover:to-[#9146FF] shadow-purple-900/40"
                  }`}
                >
                  {processing ? (
                    <span className="flex items-center justify-center gap-2">
                      <svg
                        className="animate-spin h-4 w-4 text-white"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                      </svg>
                      Rendering...
                    </span>
                  ) : sourceMode === "live" ? (
                    "🔴 Clip Last 30s (DVR)"
                  ) : (
                    "✨ Create Clip"
                  )}
                </button>
              </div>
            </div>

            {/* Current Clip Result */}
            {clipUrl && (
              <div className="bg-[#18181b] p-6 rounded-2xl border border-[#00ffa3]/30 shadow-[0_0_30px_rgba(0,255,163,0.1)] animate-in fade-in slide-in-from-top-4 duration-500">
                <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                  <span className="text-[#00ffa3]">🎉</span> Clip Ready!
                </h2>
                <div
                  className={`relative bg-black rounded-xl overflow-hidden border border-white/10 mx-auto shadow-2xl ${mode !== "standard" ? "aspect-9/16 h-87.5" : "aspect-video w-full"}`}
                >
                  <video
                    src={clipUrl}
                    controls
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="mt-4 flex gap-2">
                  <a
                    href={clipUrl}
                    download
                    className="flex-1 text-center bg-[#00ffa3] hover:bg-[#00ffa3]/90 text-black py-3 rounded-lg text-sm font-bold uppercase tracking-wider transition-colors shadow-[0_0_15px_rgba(0,255,163,0.4)]"
                  >
                    Download MP4
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Your Clips Gallery */}
        <div className="pt-12 border-t border-white/5">
          <h2 className="text-2xl font-bold mb-8 flex items-center gap-3">
            <span className="w-2 h-8 bg-gradient-to-b from-[#9146FF] to-[#00f0ff] rounded-full"></span>
            Your Library
          </h2>
          {clips.length === 0 ? (
            <div className="text-center py-20 bg-[#18181b]/50 rounded-2xl border border-white/5 border-dashed">
              <div className="text-4xl mb-4 opacity-50">🎬</div>
              <p className="text-gray-500 font-medium">No clips found yet.</p>
              <p className="text-gray-600 text-sm mt-1">
                Start clipping to build your library!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {clips.map((clip) => (
                <div
                  key={clip.filename}
                  className="bg-[#18181b] rounded-xl overflow-hidden border border-white/5 hover:border-[#9146FF]/50 transition-all duration-300 group hover:-translate-y-1 hover:shadow-[0_10px_30px_rgba(0,0,0,0.5)]"
                >
                  <div className="aspect-video bg-black relative">
                    <video
                      src={clip.url}
                      className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity duration-300"
                      onMouseOver={(e) => e.currentTarget.play()}
                      onMouseOut={(e) => {
                        e.currentTarget.pause();
                        e.currentTarget.currentTime = 0;
                      }}
                      muted
                      loop
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

                    <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2 transform translate-y-2 group-hover:translate-y-0 duration-300">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleShare(clip);
                        }}
                        className="bg-black/60 hover:bg-[#00f0ff] text-white hover:text-black p-2 rounded-full backdrop-blur-md transition-all"
                        title="Share Clip"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="18" cy="5" r="3"></circle>
                          <circle cx="6" cy="12" r="3"></circle>
                          <circle cx="18" cy="19" r="3"></circle>
                          <line
                            x1="8.59"
                            y1="13.51"
                            x2="15.42"
                            y2="17.49"
                          ></line>
                          <line
                            x1="15.41"
                            y1="6.51"
                            x2="8.59"
                            y2="10.49"
                          ></line>
                        </svg>
                      </button>
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          handleDeleteClip(clip.filename);
                        }}
                        className="bg-black/60 hover:bg-[#ff4f4d] text-white p-2 rounded-full backdrop-blur-md transition-all"
                        title="Delete Clip"
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="3 6 5 6 21 6"></polyline>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                          <line x1="10" y1="11" x2="10" y2="17"></line>
                          <line x1="14" y1="11" x2="14" y2="17"></line>
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div className="p-3">
                    <h3
                      className="text-sm font-bold text-white truncate pr-4"
                      title={clip.filename}
                    >
                      {clip.filename
                        .replace(/-[0-9]+\.mp4$/, "")
                        .replace(/-/g, " ")}
                    </h3>
                    <p className="text-[10px] text-gray-500 font-mono mt-1">
                      {new Date(clip.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
