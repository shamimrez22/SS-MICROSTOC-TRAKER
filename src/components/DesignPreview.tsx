import { useState } from 'react';
import { AssetType } from '../types';

interface DesignPreviewProps {
  imageUrl?: string;
  variant: string;
  title: string;
  assetType: AssetType;
  label?: string;
  className?: string;
}

function renderProceduralPreview(variant: string, assetType: AssetType, title: string) {
  switch (variant) {
    case 'photo-podium':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <defs>
            <linearGradient id="podBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#efe9df" />
              <stop offset="100%" stopColor="#d4c7b4" />
            </linearGradient>
            <linearGradient id="podFace" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#e5dbc9" />
              <stop offset="100%" stopColor="#b9a993" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#podBg)" />
          <path d="M0 245 Q120 220 400 248 L400 300 L0 300 Z" fill="#c7b8a1" opacity="0.55" />
          {/* Leaf shadow cast across wall */}
          <g fill="#6d5d4a" opacity="0.16">
            <ellipse cx="92" cy="70" rx="85" ry="18" transform="rotate(-24 92 70)" />
            <ellipse cx="64" cy="112" rx="70" ry="14" transform="rotate(-38 64 112)" />
            <ellipse cx="122" cy="36" rx="58" ry="12" transform="rotate(-14 122 36)" />
          </g>
          {/* Back plinth */}
          <rect x="215" y="128" width="96" height="122" rx="2" fill="url(#podFace)" />
          <ellipse cx="263" cy="128" rx="48" ry="10" fill="#f5efe6" />
          {/* Main front travertine cylinder */}
          <rect x="122" y="176" width="132" height="84" fill="#d8cbb8" />
          <rect x="188" y="176" width="66" height="84" fill="#c0b19b" opacity="0.55" />
          <ellipse cx="188" cy="176" rx="66" ry="14" fill="#f8f3eb" />
          <ellipse cx="188" cy="260" rx="66" ry="14" fill="#b4a38c" />
          {/* Small accent sphere */}
          <circle cx="116" cy="242" r="18" fill="#efe9df" />
          <path d="M104 252 A18 18 0 0 0 132 246 A18 18 0 0 1 104 252" fill="#8f7f6a" opacity="0.35" />
        </svg>
      );

    case 'photo-obsidian':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <defs>
            <linearGradient id="obsBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#040814" />
              <stop offset="55%" stopColor="#0b152a" />
              <stop offset="100%" stopColor="#061021" />
            </linearGradient>
            <linearGradient id="rib1" x1="0" y1="0" x2="1" y2="0.4">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="45%" stopColor="#0284c7" stopOpacity="0.65" />
              <stop offset="75%" stopColor="#38bdf8" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.4" />
            </linearGradient>
            <linearGradient id="rib2" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#172554" stopOpacity="0.3" />
              <stop offset="50%" stopColor="#06b6d4" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#67e8f9" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#obsBg)" />
          <path d="M-20 215 C90 120 210 265 420 95 L420 148 C220 305 100 175 -20 265 Z" fill="url(#rib1)" />
          <path d="M-20 165 C130 65 245 225 420 52 L420 74 C245 248 130 92 -20 192 Z" fill="url(#rib2)" opacity="0.7" />
          <path d="M-10 255 C140 185 260 278 420 182" stroke="#22d3ee" strokeWidth="1.4" fill="none" opacity="0.6" />
          <circle cx="315" cy="92" r="68" fill="#0ea5e9" opacity="0.09" />
        </svg>
      );

    case 'photo-water':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <defs>
            <linearGradient id="watBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="50%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#watBg)" />
          <g fill="none" stroke="#f0f9ff" strokeWidth="2.2" opacity="0.55">
            <path d="M0 60 Q70 25 140 70 T280 55 T420 72" />
            <path d="M0 118 Q85 82 170 132 T340 112 T420 128" />
            <path d="M0 178 Q60 142 135 190 T295 168 T420 192" />
            <path d="M0 236 Q95 198 190 252 T365 224 T420 245" />
          </g>
          <g fill="none" stroke="#bae6fd" strokeWidth="1.4" opacity="0.65">
            <ellipse cx="140" cy="118" rx="68" ry="26" transform="rotate(-12 140 118)" />
            <ellipse cx="268" cy="176" rx="84" ry="30" transform="rotate(8 268 176)" />
            <ellipse cx="115" cy="212" rx="48" ry="18" transform="rotate(14 115 212)" />
          </g>
          <circle cx="290" cy="70" r="32" fill="#e0f2fe" opacity="0.35" />
        </svg>
      );

    case 'photo-packaging':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#e9e4dc" />
          {/* Terrazzo flecks */}
          <g opacity="0.4">
            <polygon points="35,45 48,42 42,58" fill="#8b7355" />
            <polygon points="355,65 370,72 358,82" fill="#64748b" />
            <polygon points="315,248 330,242 326,258" fill="#92400e" />
            <polygon points="62,250 74,262 56,266" fill="#475569" />
            <circle cx="195" cy="36" r="5" fill="#78716c" />
            <circle cx="348" cy="188" r="4" fill="#a8a29e" />
          </g>
          {/* Kraft mailer box */}
          <rect x="64" y="68" width="166" height="162" rx="3" fill="#c79f6d" />
          <rect x="64" y="68" width="166" height="22" fill="#b48a57" />
          <rect x="92" y="108" width="110" height="82" rx="2" fill="#d8b484" opacity="0.65" />
          {/* Twine */}
          <line x1="147" y1="68" x2="147" y2="230" stroke="#7c5a32" strokeWidth="2.5" strokeDasharray="5 3" />
          <line x1="64" y1="149" x2="230" y2="149" stroke="#7c5a32" strokeWidth="2.5" strokeDasharray="5 3" />
          {/* Recycled tag */}
          <polygon points="268,94 338,94 338,196 303,220 268,196" fill="#f5f0e6" stroke="#b9a993" strokeWidth="1.5" />
          <circle cx="303" cy="112" r="5" fill="#e9e4dc" stroke="#8b7355" strokeWidth="1.5" />
          {/* Olive sprig */}
          <path d="M250 248 Q290 218 338 228" stroke="#4d6b3c" strokeWidth="2" fill="none" />
          <ellipse cx="272" cy="228" rx="12" ry="5" fill="#5e7f48" transform="rotate(-35 272 228)" />
          <ellipse cx="298" cy="218" rx="12" ry="5" fill="#4d6b3c" transform="rotate(-15 298 218)" />
          <ellipse cx="322" cy="236" rx="11" ry="4.5" fill="#6b8f55" transform="rotate(24 322 236)" />
        </svg>
      );

    case 'vec-pattern':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#fff1f2" />
          {[0, 1, 2, 3, 4].map((col) =>
            [0, 1, 2, 3].map((row) => {
              const cx = col * 88 + (row % 2 === 0 ? 28 : 72);
              const cy = row * 78 + 34;
              const isDark = (col + row) % 2 === 0;
              return (
                <g key={`${col}-${row}`} transform={`translate(${cx},${cy})`}>
                  <path
                    d="M0 10 C-14 -2 -18 -14 -9 -18 C-4 -20 0 -14 0 -11 C0 -14 4 -20 9 -18 C18 -14 14 -2 0 10 Z"
                    fill={isDark ? '#881337' : '#f43f5e'}
                    opacity={isDark ? 0.9 : 0.45}
                  />
                  <ellipse cx="18" cy="-4" rx="8" ry="3" fill="#be123c" opacity="0.25" transform="rotate(-25 18 -4)" />
                  <circle cx="-18" cy="4" r="2.5" fill="#9f1239" opacity="0.4" />
                </g>
              );
            })
          )}
        </svg>
      );

    case 'vec-alpana':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#5b0f14" />
          <g stroke="#f5d08a" strokeWidth="1.5" fill="none">
            <line x1="0" y1="24" x2="400" y2="24" />
            <line x1="0" y1="276" x2="400" y2="276" />
          </g>
          <g transform="translate(200,150)">
            <circle r="92" fill="none" stroke="#f5d08a" strokeWidth="1.6" />
            <circle r="76" fill="none" stroke="#fef3c7" strokeWidth="1" strokeDasharray="4 4" />
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <g key={deg} transform={`rotate(${deg})`}>
                <path d="M0 -18 Q12 -46 0 -72 Q-12 -46 0 -18 Z" fill="#fef3c7" opacity="0.88" />
                <path d="M0 -72 Q8 -88 0 -100 Q-8 -88 0 -72 Z" fill="#d97706" opacity="0.92" />
              </g>
            ))}
            <circle r="22" fill="#991b1b" stroke="#f5d08a" strokeWidth="2" />
            <circle r="9" fill="#fef3c7" />
          </g>
        </svg>
      );

    case 'vec-esg':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#081421" />
          <g stroke="#10b981" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* Tile 1: Solar */}
            <rect x="38" y="42" width="92" height="92" rx="10" stroke="#1e2d4a" strokeWidth="1.5" />
            <polygon points="62,102 74,74 108,74 96,102" stroke="#10b981" />
            <line x1="68" y1="88" x2="102" y2="88" stroke="#10b981" />
            <line x1="85" y1="74" x2="79" y2="102" stroke="#10b981" />
            {/* Tile 2: Turbine */}
            <rect x="154" y="42" width="92" height="92" rx="10" stroke="#1e2d4a" strokeWidth="1.5" />
            <line x1="200" y1="86" x2="200" y2="116" stroke="#22d3ee" />
            <line x1="200" y1="86" x2="200" y2="62" stroke="#22d3ee" />
            <line x1="200" y1="86" x2="178" y2="98" stroke="#22d3ee" />
            <line x1="200" y1="86" x2="222" y2="98" stroke="#22d3ee" />
            <circle cx="200" cy="86" r="3" fill="#22d3ee" />
            {/* Tile 3: Water loop */}
            <rect x="270" y="42" width="92" height="92" rx="10" stroke="#1e2d4a" strokeWidth="1.5" />
            <path d="M316 64 C302 84 298 94 298 100 A18 18 0 0 0 334 100 C334 94 330 84 316 64 Z" stroke="#38bdf8" />
            {/* Tile 4: Leaf */}
            <rect x="38" y="160" width="92" height="92" rx="10" stroke="#1e2d4a" strokeWidth="1.5" />
            <path d="M64 226 C64 190 92 182 108 182 C108 202 98 226 64 226 Z" stroke="#34d399" />
            <line x1="64" y1="226" x2="94" y2="196" stroke="#34d399" />
            {/* Tile 5: Battery */}
            <rect x="154" y="160" width="92" height="92" rx="10" stroke="#1e2d4a" strokeWidth="1.5" />
            <rect x="176" y="190" width="46" height="28" rx="4" stroke="#22d3ee" />
            <line x1="226" y1="199" x2="226" y2="209" stroke="#22d3ee" />
            <polygon points="200,196 193,205 200,205 198,213 206,203 199,203" fill="#10b981" stroke="none" />
            {/* Tile 6: Recycling */}
            <rect x="270" y="160" width="92" height="92" rx="10" stroke="#1e2d4a" strokeWidth="1.5" />
            <circle cx="316" cy="206" r="20" stroke="#10b981" strokeDasharray="10 6" />
            <polyline points="310,186 318,186 315,193" stroke="#10b981" />
          </g>
        </svg>
      );

    case 'vec-medical':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#0b1526" />
          <g stroke="#38bdf8" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
            {/* Lab Flask */}
            <rect x="44" y="54" width="90" height="90" rx="8" stroke="#1e2d4a" strokeWidth="1.5" />
            <path d="M82 76 L96 76 M84 76 L84 92 L70 120 L108 120 L94 92 L94 76" stroke="#22d3ee" />
            <line x1="75" y1="108" x2="103" y2="108" stroke="#14b8a6" />
            {/* ECG */}
            <rect x="155" y="54" width="90" height="90" rx="8" stroke="#1e2d4a" strokeWidth="1.5" />
            <polyline points="168,100 184,100 192,80 202,118 212,92 220,100 232,100" stroke="#38bdf8" />
            {/* Vial */}
            <rect x="266" y="54" width="90" height="90" rx="8" stroke="#1e2d4a" strokeWidth="1.5" />
            <rect x="300" y="76" width="22" height="44" rx="4" stroke="#14b8a6" />
            <line x1="297" y1="76" x2="325" y2="76" stroke="#14b8a6" />
            {/* Bottom Cross / Grid */}
            <rect x="44" y="164" width="312" height="82" rx="8" stroke="#1e2d4a" strokeWidth="1.5" />
            <line x1="68" y1="205" x2="332" y2="205" stroke="#1e2d4a" strokeDasharray="4 5" />
            <circle cx="110" cy="205" r="14" stroke="#22d3ee" />
            <path d="M110 199 V211 M104 205 H116" stroke="#22d3ee" />
            <rect x="182" y="191" width="36" height="28" rx="4" stroke="#38bdf8" />
            <circle cx="290" cy="205" r="14" stroke="#14b8a6" />
            <circle cx="290" cy="205" r="5" fill="#14b8a6" stroke="none" />
          </g>
        </svg>
      );

    case 'ill-books':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#1e2536" />
          <rect x="24" y="20" width="352" height="260" rx="4" fill="#273046" />
          {/* Books stack */}
          <rect x="92" y="200" width="216" height="34" rx="3" fill="#be123c" />
          <rect x="108" y="168" width="184" height="32" rx="3" fill="#f5e6c8" />
          <rect x="122" y="138" width="156" height="30" rx="3" fill="#0f766e" />
          {/* Spine details */}
          <rect x="104" y="208" width="192" height="4" fill="#fda4af" opacity="0.45" />
          <rect x="124" y="176" width="152" height="4" fill="#b45309" opacity="0.3" />
          {/* Rising crimson botanicals */}
          <path d="M200 138 Q192 92 214 58" stroke="#f5e6c8" strokeWidth="2" fill="none" />
          <path d="M196 138 Q166 108 148 76" stroke="#cbd5e1" strokeWidth="1.6" fill="none" />
          <circle cx="214" cy="58" r="13" fill="#e11d48" />
          <circle cx="214" cy="58" r="5" fill="#fde68a" />
          <circle cx="148" cy="76" r="10" fill="#f43f5e" />
          <ellipse cx="176" cy="108" rx="14" ry="6" fill="#34d399" opacity="0.8" transform="rotate(-40 176 108)" />
          <ellipse cx="222" cy="96" rx="15" ry="6" fill="#10b981" opacity="0.75" transform="rotate(28 222 96)" />
        </svg>
      );

    case 'ill-hydro':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#0c192c" />
          {/* Subtle grid */}
          <g stroke="#1e3a5f" strokeWidth="0.8">
            {[60, 120, 180, 240, 300, 360].map((x) => (
              <line key={x} x1={x} y1="0" x2={x} y2="300" />
            ))}
            {[60, 120, 180, 240].map((y) => (
              <line key={y} x1="0" y1={y} x2="400" y2={y} />
            ))}
          </g>
          {/* Isometric green roof block */}
          <polygon points="200,56 320,108 200,158 80,108" fill="#10b981" opacity="0.82" />
          <polygon points="80,108 200,158 200,184 80,134" fill="#334155" />
          <polygon points="320,108 200,158 200,184 320,134" fill="#1e293b" />
          {/* Underground water filtration tank */}
          <rect x="130" y="198" width="140" height="62" rx="6" fill="#0f2942" stroke="#38bdf8" strokeWidth="2" />
          <rect x="134" y="220" width="132" height="36" rx="3" fill="#0284c7" opacity="0.78" />
          <path d="M134 220 Q168 210 200 220 T266 220" stroke="#bae6fd" strokeWidth="2" fill="none" />
          {/* Downpipe */}
          <line x1="200" y1="158" x2="200" y2="216" stroke="#7dd3fc" strokeWidth="4" strokeDasharray="6 4" />
        </svg>
      );

    case 'ill-archway':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <defs>
            <linearGradient id="twSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#08122b" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
          </defs>
          <rect width="400" height="300" fill="url(#twSky)" />
          {/* Courtyard walls & pointed arch */}
          <path d="M0 0 H400 V300 H282 V168 Q282 78 200 58 Q118 78 118 168 V300 H0 Z" fill="#0e2438" />
          <path d="M118 300 V168 Q118 78 200 58 Q282 78 282 168 V300" stroke="#e4c583" strokeWidth="2.5" fill="none" />
          {/* Crescent moon */}
          <path d="M214 118 A22 22 0 1 1 186 142 A18 18 0 1 0 214 118 Z" fill="#fef08a" />
          {/* Reflection pool */}
          <rect x="118" y="226" width="164" height="74" fill="#0f3c5c" />
          <ellipse cx="200" cy="252" rx="46" ry="8" fill="#fef08a" opacity="0.22" />
          {/* Hanging lantern */}
          <line x1="200" y1="58" x2="200" y2="148" stroke="#e4c583" strokeWidth="1.5" />
          <polygon points="188,162 200,148 212,162 212,188 200,200 188,188" fill="#f59e0b" stroke="#fef08a" strokeWidth="1.5" />
          <circle cx="200" cy="175" r="24" fill="#fbbf24" opacity="0.18" />
        </svg>
      );

    case 'ill-ceramics':
      return (
        <svg viewBox="0 0 400 300" className="w-full h-full object-cover" aria-hidden="true">
          <rect width="400" height="300" fill="#e7dfd5" />
          <rect x="0" y="222" width="400" height="78" fill="#c7b8a3" />
          {/* Tall slate vessel */}
          <path d="M126 232 C126 176 142 146 154 136 V96 H178 V136 C190 146 206 176 206 232 Z" fill="#334155" />
          {/* Dried botanicals */}
          <line x1="166" y1="96" x2="146" y2="42" stroke="#78716c" strokeWidth="2" />
          <line x1="166" y1="96" x2="196" y2="38" stroke="#78716c" strokeWidth="1.8" />
          <circle cx="146" cy="42" r="6" fill="#d6d3d1" />
          <ellipse cx="196" cy="48" rx="9" ry="18" fill="#d6b48a" transform="rotate(14 196 48)" />
          {/* Terracotta round vessel */}
          <circle cx="238" cy="206" r="38" fill="#c26d4f" />
          <rect x="226" y="156" width="24" height="16" fill="#a8553a" />
          {/* Small ivory bowl */}
          <path d="M78 232 A30 22 0 0 0 138 232 Z" fill="#f5f0e8" />
        </svg>
      );

    default:
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-slate-50 to-indigo-50 p-4 text-center">
          <span className="text-xs font-mono font-bold text-blue-600 tracking-wide">
            {assetType === 'image' ? 'PHOTO CONCEPT' : assetType === 'vector' ? 'VECTOR ARTWORK' : 'EDITORIAL ART'}
          </span>
          <span className="mt-1.5 text-sm font-bold text-slate-800 line-clamp-2">{title}</span>
        </div>
      );
  }
}

export function DesignPreview({
  imageUrl,
  variant,
  title,
  assetType,
  label,
  className = '',
}: DesignPreviewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(imageUrl) && !imgFailed;

  return (
    <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
      {showImage ? (
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        renderProceduralPreview(variant, assetType, title)
      )}

      {/* Subtle gradient scrim + crisp unboxed caption only when label provided */}
      {label && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#060b16]/85 via-[#060b16]/35 to-transparent px-3 pt-6 pb-2 flex items-center justify-between text-[11px] font-medium text-slate-200/95">
          <span>{label}</span>
          <span className="font-mono text-[10px] text-slate-300/80 uppercase">
            {assetType}
          </span>
        </div>
      )}
    </div>
  );
}
