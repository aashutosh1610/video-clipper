"use client";

type Clip = {
  filename: string;
  url: string;
  createdAt: string;
};

interface ClipGalleryProps {
  clips: Clip[];
  handleShare: (clip: Clip) => void;
  handleDeleteClip: (filename: string) => void;
}

export default function ClipGallery({
  clips,
  handleShare,
  handleDeleteClip,
}: ClipGalleryProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-white flex items-center gap-2">
        📂 Your Clips Library
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
        {clips.length === 0 ? (
          <div className="col-span-full text-center py-12 text-gray-500 bg-[#18181b]/50 rounded-xl border border-white/5 border-dashed">
            No clips yet. Create your first masterpiece!
          </div>
        ) : (
          clips.map((clip) => (
            <div
              key={clip.filename}
              className="group bg-[#18181b] rounded-xl overflow-hidden border border-white/5 hover:border-[#9146FF]/50 transition-all hover:scale-[1.02] hover:shadow-[0_0_20px_rgba(145,70,255,0.2)] flex flex-col"
            >
              <div className="relative aspect-video bg-black/50">
                <video
                  src={clip.url}
                  className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                  onMouseOver={(e) => e.currentTarget.play()}
                  onMouseOut={(e) => {
                    e.currentTarget.pause();
                    e.currentTarget.currentTime = 0;
                  }}
                  muted
                />
                <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex gap-2">
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      handleShare(clip);
                    }}
                    className="bg-black/60 hover:bg-[#9146FF] text-white p-2 rounded-full backdrop-blur-md transition-all scale-90 hover:scale-105"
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
                      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
                      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
                    </svg>
                  </button>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      handleDeleteClip(clip.filename);
                    }}
                    className="bg-black/60 hover:bg-[#ff4f4d] text-white p-2 rounded-full backdrop-blur-md transition-all scale-90 hover:scale-105"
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
                <p className="text-[10px] text-gray-500 font-mono mt-1 flex justify-between items-center">
                  <span>{new Date(clip.createdAt).toLocaleDateString()}</span>
                  <a
                    href={clip.url}
                    download
                    className="text-[#9146FF] hover:text-white transition-colors"
                  >
                    ⬇ Download
                  </a>
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
