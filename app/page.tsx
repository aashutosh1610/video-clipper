"use client";

import { useState, useRef, useEffect } from "react";
import VideoPlayer from "./components/VideoPlayer";
import ClipSettings from "./components/ClipSettings";
import ClipGallery from "./components/ClipGallery";
import Timeline from "./components/Timeline";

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

  // Crop Boxes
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

  const [liveDuration, setLiveDuration] = useState(30);
  const [portraitCrop, setPortraitCrop] = useState<CropBox>({
    x: 25,
    y: 10,
    width: 25,
    height: 80,
  });

  const [emojis, setEmojis] = useState<
    { id: string; url: string; x: number; y: number; scale: number }[]
  >([]);

  const addEmoji = () => {
    const sampleEmojis = [
      "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/512.gif",
      "https://fonts.gstatic.com/s/e/notoemoji/latest/1f602/512.gif",
      "https://fonts.gstatic.com/s/e/notoemoji/latest/1f4af/512.gif",
    ];
    const randomEmoji =
      sampleEmojis[Math.floor(Math.random() * sampleEmojis.length)];

    setEmojis((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        url: randomEmoji,
        x: 40,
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

  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<string | null>(null);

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

  const handleClip = async () => {
    setProcessing(true);
    setClipUrl(null);
    try {
      const payload: {
        videoUrl: string;
        startTime: number;
        endTime: number;
        text: string;
        title: string;
        brandName: string;
        logo: string | null;
        live: boolean;
        duration?: number;
        emojis: typeof emojis;
        portrait?: boolean;
        splitView?: boolean;
        screenCrop?: { x: number; y: number; w: number; h: number };
        camCrop?: { x: number; y: number; w: number; h: number };
      } = {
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
        payload.screenCrop = {
          x: portraitCrop.x / 100,
          y: portraitCrop.y / 100,
          w: portraitCrop.width / 100,
          h: portraitCrop.height / 100,
        };
      } else if (mode === "split") {
        payload.splitView = true;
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
        setClipTitle("");
        fetchClips();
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
        fetchClips();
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
            </h1>
            <p className="text-gray-400 text-sm">
              Create viral clips in seconds. Streamlined & Powerful.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Player & Timeline */}
          <div className="lg:col-span-2 space-y-6">
            <VideoPlayer
              videoRef={videoRef}
              playerRef={playerRef}
              videoUrl={videoUrl}
              mode={mode}
              logoUrl={logoUrl}
              overlayText={overlayText}
              brandName={brandName}
              portraitCrop={portraitCrop}
              setPortraitCrop={setPortraitCrop}
              camCrop={camCrop}
              setCamCrop={setCamCrop}
              screenCrop={screenCrop}
              setScreenCrop={setScreenCrop}
              emojis={emojis}
              updateEmoji={updateEmoji}
              removeEmoji={removeEmoji}
              onLoadedMetadata={handleMetadata}
            />

            <Timeline
              startTime={startTime}
              endTime={endTime}
              duration={duration}
              onChange={handleSliderChange}
            />
          </div>

          {/* Right Column: Controls */}
          <ClipSettings
            sourceMode={sourceMode}
            setSourceMode={setSourceMode}
            videoUrl={videoUrl}
            setVideoUrl={setVideoUrl}
            liveUrl={liveUrl}
            setLiveUrl={setLiveUrl}
            liveDuration={liveDuration}
            setLiveDuration={setLiveDuration}
            mode={mode}
            setMode={setMode}
            brandName={brandName}
            setBrandName={setBrandName}
            logoFile={logoFile}
            handleLogoUpload={handleLogoUpload}
            overlayText={overlayText}
            setOverlayText={setOverlayText}
            clipTitle={clipTitle}
            setClipTitle={setClipTitle}
            handleClip={handleClip}
            processing={processing}
            addEmoji={addEmoji}
          />
        </div>

        {/* Current Clip Result */}
        {clipUrl && (
          <div className="bg-[#18181b] p-6 rounded-2xl border border-[#00ffa3]/30 shadow-[0_0_30px_rgba(0,255,163,0.1)] animate-in fade-in slide-in-from-top-4 duration-500">
            <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <span className="text-[#00ffa3]">🎉</span> Clip Ready!
            </h2>
            <div
              className={`relative bg-black rounded-xl overflow-hidden border border-white/10 mx-auto shadow-2xl ${
                mode !== "standard"
                  ? "aspect-9/16 h-87.5"
                  : "aspect-video w-full"
              }`}
            >
              <video
                src={clipUrl}
                controls
                className="w-full h-full object-contain"
                crossOrigin="anonymous"
              />
            </div>
            <div className="mt-4 flex justify-end gap-3">
              <a
                href={clipUrl}
                download
                className="px-6 py-2.5 bg-[#00ffa3] hover:bg-[#00e090] text-black font-bold rounded-lg transition-all shadow-[0_0_15px_rgba(0,255,163,0.4)] flex items-center gap-2"
              >
                📥 Download
              </a>
            </div>
          </div>
        )}

        {/* Clip Gallery */}
        <ClipGallery
          clips={clips}
          handleShare={handleShare}
          handleDeleteClip={handleDeleteClip}
        />
      </div>
    </div>
  );
}
