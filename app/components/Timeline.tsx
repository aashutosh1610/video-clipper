"use client";

import Slider from "rc-slider";

interface TimelineProps {
  startTime: number;
  endTime: number;
  duration: number;
  onChange: (value: number | number[]) => void;
}

export default function Timeline({
  startTime,
  endTime,
  duration,
  onChange,
}: TimelineProps) {
  return (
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
          onChange={onChange}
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
  );
}
