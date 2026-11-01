interface CloudLabLogoProps {
  size?: number;
  className?: string;
  variant?: 'icon' | 'full';
}

export function CloudLabLogo({ size = 24, className = '', variant = 'icon' }: CloudLabLogoProps) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      {/* Precision Geometric Cloud Lab Emblem */}
      <div
        className="relative flex items-center justify-center rounded-lg bg-gradient-to-b from-[#222222] to-[#0a0a0a] border border-[#333333] shadow-md shrink-0 group-hover:border-[#555555] transition-all"
        style={{ width: size, height: size }}
      >
        <svg
          width={Math.round(size * 0.68)}
          height={Math.round(size * 0.68)}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Subtle ambient backglow */}
          <circle cx="12" cy="12" r="9" fill="url(#cloudlab-ambient)" opacity="0.3" />

          {/* Precision Cloud Silhouette - Modern Crystalline Vectors */}
          <path
            d="M6.5 17.5H17.8C20.1 17.5 21.8 15.6 21.5 13.3C21.2 11.2 19.3 9.6 17.2 9.7C16.8 9.7 16.4 9.8 16.1 10C15.4 7.2 12.8 5.2 9.8 5.5C7.1 5.8 4.9 8.1 4.8 10.9C3.2 11.5 2.2 13.2 2.5 15C2.8 16.5 4.5 17.5 6.5 17.5Z"
            stroke="url(#cloudlab-gradient)"
            strokeWidth="1.6"
            strokeLinejoin="round"
            fill="url(#cloudlab-fill)"
          />

          {/* Internal Laboratory Core & Network Nodes */}
          <path
            d="M8.5 14L12 10.5L15.5 14"
            stroke="#ffffff"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="10.5" r="1.5" fill="#38bdf8" />
          <circle cx="8.5" cy="14" r="1.2" fill="#a78bfa" />
          <circle cx="15.5" cy="14" r="1.2" fill="#34d399" />

          <defs>
            <linearGradient id="cloudlab-gradient" x1="2" y1="5" x2="22" y2="18" gradientUnits="userSpaceOnUse">
              <stop stopColor="#ffffff" />
              <stop offset="0.5" stopColor="#e4e4e7" />
              <stop offset="1" stopColor="#71717a" />
            </linearGradient>
            <linearGradient id="cloudlab-fill" x1="12" y1="5" x2="12" y2="18" gradientUnits="userSpaceOnUse">
              <stop stopColor="#ffffff" stopOpacity="0.12" />
              <stop offset="1" stopColor="#000000" stopOpacity="0.5" />
            </linearGradient>
            <radialGradient id="cloudlab-ambient" cx="0.5" cy="0.5" r="0.5">
              <stop stopColor="#8b5cf6" stopOpacity="0.6" />
              <stop offset="1" stopColor="#3b82f6" stopOpacity="0" />
            </radialGradient>
          </defs>
        </svg>
      </div>

      {variant === 'full' && (
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-sm tracking-tight text-white font-sans">
              Cloud Lab
            </span>
            <span className="rounded bg-[#1a1a1a] border border-[#2e2e2e] px-1.5 py-0.2 text-[9px] font-mono text-[#a1a1aa]">
              v2.0
            </span>
          </div>
          <span className="text-[10px] text-[#71717a] font-mono leading-none">
            Infrastructure OS
          </span>
        </div>
      )}
    </div>
  );
}
