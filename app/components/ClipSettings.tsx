"use client";

import Slider from "rc-slider";

interface ClipSettingsProps {
  sourceMode: "vod" | "live";
  setSourceMode: (mode: "vod" | "live") => void;
  videoUrl: string;
  setVideoUrl: (url: string) => void;
  liveUrl: string;
  setLiveUrl: (url: string) => void;
  liveDuration: number;
  setLiveDuration: (duration: number) => void;
  mode: "standard" | "portrait" | "split";
  setMode: (mode: "standard" | "portrait" | "split") => void;
  brandName: string;
  setBrandName: (name: string) => void;
  logoFile: string | null;
  handleLogoUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  overlayText: string;
  setOverlayText: (text: string) => void;
  clipTitle: string;
  setClipTitle: (title: string) => void;
  handleClip: () => void;
  processing: boolean;
  addEmoji: () => void;
}

export default function ClipSettings({
  sourceMode,
  setSourceMode,
  videoUrl,
  setVideoUrl,
  liveUrl,
  setLiveUrl,
  liveDuration,
  setLiveDuration,
  mode,
  setMode,
  brandName,
  setBrandName,
  logoFile,
  handleLogoUpload,
  overlayText,
  setOverlayText,
  clipTitle,
  setClipTitle,
  handleClip,
  processing,
  addEmoji,
}: ClipSettingsProps) {
  return (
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
              <span className="text-[#ff4f4d] font-mono">{liveDuration}s</span>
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
              Captures the path <strong>{liveDuration} seconds</strong> of the
              live stream. A short buffer ensures stability.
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
                onClick={() =>
                  setMode(m.id as "standard" | "portrait" | "split")
                }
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
                  ? "bg-linear-to-r from-[#ff4f4d] to-red-600 hover:to-red-500 shadow-red-900/40"
                  : "bg-linear-to-r from-[#9146FF] to-[#772CE8] hover:to-[#9146FF] shadow-purple-900/40"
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
    </div>
  );
}
