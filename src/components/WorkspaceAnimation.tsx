import React from 'react';

interface WorkspaceAnimationProps {
  parallax?: { x: number; y: number };
}

export const WorkspaceAnimation: React.FC<WorkspaceAnimationProps> = ({
  parallax = { x: 0, y: 0 }
}) => {
  // Subtle 6px relative parallax shift between background card (-3px..+3px) and foreground desk (+3px..-3px)
  const bgStyle: React.CSSProperties = {
    transform: `translate3d(${(-parallax.x * 3).toFixed(2)}px, ${(-parallax.y * 3).toFixed(2)}px, 0)`,
    transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)'
  };

  const fgStyle: React.CSSProperties = {
    transform: `translate3d(${(parallax.x * 3).toFixed(2)}px, ${(parallax.y * 3).toFixed(2)}px, 0)`,
    transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)'
  };

  // Generate dot-matrix pattern points
  const dotMatrixLeft = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 5; col++) {
      dotMatrixLeft.push({ x: 86 + col * 10, y: 126 + row * 10 });
    }
  }

  const dotMatrixRight = [];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      dotMatrixRight.push({ x: 204 + col * 9, y: 128 + row * 9 });
    }
  }

  return (
    <div className="w-full max-w-[480px] select-none" aria-hidden="true">
      <svg
        viewBox="0 0 500 390"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto overflow-visible"
      >
        <defs>
          <pattern id="workspace-grid" width="24" height="24" patternUnits="userSpaceOnUse">
            <path
              d="M 24 0 L 0 0 0 24"
              fill="none"
              stroke="#E5E7EB"
              strokeWidth="0.75"
              strokeOpacity="0.65"
            />
          </pattern>
        </defs>

        {/* Architectural Grid & Ground Base */}
        <g style={bgStyle}>
          <rect x="34" y="34" width="432" height="314" rx="12" fill="url(#workspace-grid)" opacity="0.7" />
          <rect x="74" y="92" width="136" height="162" rx="6" fill="#F3F4F6" />

          {/* Minimalist Dot Matrix Accents */}
          {dotMatrixLeft.map((pt, idx) => (
            <circle
              key={`dl-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r="1.7"
              fill={idx % 7 === 0 ? '#CC0000' : '#E5E7EB'}
              fillOpacity={idx % 7 === 0 ? '0.45' : '1'}
            />
          ))}
          {dotMatrixRight.map((pt, idx) => (
            <circle
              key={`dr-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r="1.5"
              fill="#E5E7EB"
            />
          ))}

          {/* Framed Shelf / Bookshelf Backdrop under desk right */}
          <rect x="262" y="254" width="128" height="88" rx="4" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1.2" />
          <line x1="262" y1="298" x2="390" y2="298" stroke="#E5E7EB" strokeWidth="1.2" />
          {/* Minimalist books row 1 */}
          <rect x="274" y="266" width="8" height="32" rx="1.5" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="1" />
          <rect x="285" y="262" width="10" height="36" rx="1.5" fill="#111827" />
          <rect x="298" y="270" width="8" height="28" rx="1.5" fill="#E5E7EB" />
          <rect x="310" y="264" width="9" height="34" rx="1.5" fill="#CC0000" fillOpacity="0.85" />
          <rect x="323" y="268" width="12" height="30" rx="1.5" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="1" />
          <rect x="342" y="265" width="8" height="33" rx="1.5" fill="#111827" />
          <rect x="354" y="272" width="9" height="26" rx="1.5" fill="#E5E7EB" />
          {/* Minimalist books row 2 */}
          <rect x="276" y="308" width="10" height="34" rx="1.5" fill="#E5E7EB" />
          <rect x="290" y="314" width="9" height="28" rx="1.5" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="1" />
          <rect x="304" y="309" width="8" height="33" rx="1.5" fill="#111827" />
          <rect x="318" y="312" width="10" height="30" rx="1.5" fill="#E5E7EB" />
          <rect x="333" y="307" width="9" height="35" rx="1.5" fill="#CC0000" />
          <rect x="347" y="315" width="11" height="27" rx="1.5" fill="#F3F4F6" stroke="#E5E7EB" strokeWidth="1" />

          {/* Minimalist Wall Clock */}
          <g>
            <circle cx="344" cy="72" r="20" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1.5" />
            <circle cx="344" cy="72" r="16" fill="#F3F4F6" fillOpacity="0.45" />
            {/* Hour tick marks */}
            <line x1="344" y1="56" x2="344" y2="59" stroke="#111827" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="344" y1="85" x2="344" y2="88" stroke="#111827" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="328" y1="72" x2="331" y2="72" stroke="#111827" strokeWidth="1.3" strokeLinecap="round" />
            <line x1="357" y1="72" x2="360" y2="72" stroke="#111827" strokeWidth="1.3" strokeLinecap="round" />
            {/* Static hour hand */}
            <line x1="344" y1="72" x2="351" y2="66" stroke="#111827" strokeWidth="1.8" strokeLinecap="round" />
            {/* Rotating minute hand */}
            <line
              x1="344"
              y1="72"
              x2="344"
              y2="59"
              stroke="#CC0000"
              strokeWidth="1.6"
              strokeLinecap="round"
              className="animate-clock-minute"
            />
            <circle cx="344" cy="72" r="2.2" fill="#111827" />
          </g>

          {/* Floating Translucent Attendance UI Card */}
          <g className="animate-float-card">
            <rect
              x="228"
              y="112"
              width="196"
              height="126"
              rx="12"
              fill="#FFFFFF"
              fillOpacity="0.95"
              stroke="#E5E7EB"
              strokeWidth="1.5"
            />
            {/* Card Top Bar */}
            <rect x="242" y="126" width="64" height="7" rx="3.5" fill="#111827" />
            <rect x="372" y="125" width="38" height="9" rx="4.5" fill="#FFF5F5" stroke="#CC0000" strokeOpacity="0.3" strokeWidth="1" />
            <circle cx="380" cy="129.5" r="2" fill="#CC0000" />
            <rect x="385" y="128" width="18" height="3" rx="1.5" fill="#CC0000" />

            <line x1="228" y1="144" x2="424" y2="144" stroke="#F3F4F6" strokeWidth="1.2" />

            {/* Skeleton Row 1 */}
            <rect x="242" y="154" width="168" height="20" rx="6" fill="#F3F4F6" fillOpacity="0.65" />
            <circle cx="254" cy="164" r="4" fill="#E5E7EB" className="animate-dot-seq-1" />
            <rect x="264" y="160.5" width="66" height="4" rx="2" fill="#111827" fillOpacity="0.75" />
            <rect x="264" y="167" width="40" height="2.5" rx="1.25" fill="#E5E7EB" />
            <rect x="374" y="160" width="26" height="8" rx="4" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1" />

            {/* Skeleton Row 2 */}
            <rect x="242" y="180" width="168" height="20" rx="6" fill="#F3F4F6" fillOpacity="0.65" />
            <circle cx="254" cy="190" r="4" fill="#E5E7EB" className="animate-dot-seq-2" />
            <rect x="264" y="186.5" width="54" height="4" rx="2" fill="#111827" fillOpacity="0.75" />
            <rect x="264" y="193" width="48" height="2.5" rx="1.25" fill="#E5E7EB" />
            <rect x="374" y="186" width="26" height="8" rx="4" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1" />

            {/* Skeleton Row 3 */}
            <rect x="242" y="206" width="168" height="20" rx="6" fill="#F3F4F6" fillOpacity="0.65" />
            <circle cx="254" cy="216" r="4" fill="#E5E7EB" className="animate-dot-seq-3" />
            <rect x="264" y="212.5" width="72" height="4" rx="2" fill="#111827" fillOpacity="0.75" />
            <rect x="264" y="219" width="34" height="2.5" rx="1.25" fill="#E5E7EB" />
            <rect x="374" y="212" width="26" height="8" rx="4" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1" />
          </g>
        </g>

        {/* Foreground Desk, Person, Monitor, Live Sync Pulse & Plant */}
        <g style={fgStyle}>
          {/* Ground Shadow Strip */}
          <ellipse cx="242" cy="346" rx="190" ry="6" fill="#F3F4F6" />

          {/* Live Sync Pulse Badge above Monitor */}
          <g>
            <rect x="134" y="128" width="44" height="34" rx="8" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1.4" />
            <circle cx="156" cy="145" r="8" fill="#CC0000" fillOpacity="0.22" className="animate-sync-pulse" />
            <circle cx="156" cy="145" r="6" fill="#CC0000" />
            <path
              d="M153.2 145.2L155.2 147.2L159 143.2"
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Desk Structure */}
          <rect x="92" y="232" width="176" height="9" rx="4.5" fill="#111827" />
          <rect x="176" y="241" width="7" height="103" rx="2" fill="#E5E7EB" />
          <rect x="162" y="340" width="36" height="4" rx="2" fill="#111827" />

          {/* Monitor & Stand */}
          <rect x="179" y="177" width="60" height="42" rx="4" fill="#FFFFFF" stroke="#111827" strokeWidth="2.2" />
          <rect x="184" y="182" width="50" height="32" rx="2" fill="#F3F4F6" />
          <rect x="189" y="188" width="24" height="4" rx="2" fill="#CC0000" />
          <rect x="189" y="196" width="38" height="3" rx="1.5" fill="#E5E7EB" />
          <rect x="189" y="203" width="30" height="3" rx="1.5" fill="#E5E7EB" />
          {/* Stand neck */}
          <path d="M204 219L201 232H217L214 219H204Z" fill="#111827" />

          {/* Office Chair */}
          <path d="M98 202C98 197.582 101.582 194 106 194H112C116.418 194 120 197.582 120 202V256H104C100.686 256 98 253.314 98 250V202Z" fill="#111827" />
          <rect x="104" y="256" width="54" height="9" rx="4.5" fill="#111827" />
          <rect x="128" y="265" width="6" height="72" fill="#111827" />
          <rect x="108" y="337" width="46" height="4.5" rx="2.25" fill="#111827" />
          <circle cx="112" cy="343.5" r="3" fill="#111827" />
          <circle cx="150" cy="343.5" r="3" fill="#111827" />

          {/* Minimalist Seated Person */}
          {/* Back Leg */}
          <path d="M138 258L192 268L216 334L204 338L178 282L134 274Z" fill="#E5E7EB" stroke="#111827" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Front Leg */}
          <path d="M126 254L184 268L224 332L211 338L170 282L120 270Z" fill="#F3F4F6" stroke="#111827" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Shoes */}
          <path d="M210 336L228 331L233 342H209Z" fill="#111827" />
          <path d="M202 337L218 334L222 343H201Z" fill="#111827" />
          {/* Torso */}
          <path d="M116 204C116 195 123 189 132 189H142C150 189 156 196 156 205V256H116V204Z" fill="#111827" />
          {/* Shirt collar / subtle white accent */}
          <path d="M133 189L139 198L145 189" fill="#FFFFFF" />
          {/* Arm & Hand typing */}
          <path d="M136 200L154 226L184 227L184 233L149 233L128 208Z" fill="#FFFFFF" stroke="#111827" strokeWidth="1.6" strokeLinejoin="round" />
          {/* Neck & Head */}
          <rect x="134" y="177" width="9" height="14" rx="4" fill="#E5E7EB" stroke="#111827" strokeWidth="1.4" />
          <circle cx="139" cy="168" r="12" fill="#FFFFFF" stroke="#111827" strokeWidth="1.6" />
          {/* Stylized Hair */}
          <path
            d="M127 166C127 158 133 153 141 154C147 154.5 151 159 151 164C147 162 142 162 137 164C133 166 131 170 129 172C127.5 170.5 127 168.5 127 166Z"
            fill="#111827"
          />
          {/* Minimalist Wire Trash Bin */}
          <g>
            <path d="M236 312H260L256 344H240L236 312Z" fill="#FFFFFF" stroke="#E5E7EB" strokeWidth="1.4" />
            <line x1="242" y1="312" x2="244" y2="344" stroke="#E5E7EB" strokeWidth="1.1" />
            <line x1="254" y1="312" x2="252" y2="344" stroke="#E5E7EB" strokeWidth="1.1" />
            <line x1="238" y1="328" x2="258" y2="328" stroke="#E5E7EB" strokeWidth="1.1" />
          </g>

          {/* Geometric Desk Plant with #CC0000 Pot Accent & Swaying Leaves */}
          <g>
            <g className="animate-plant-sway">
              <path
                d="M418 320C418 302 414 290 418 282C422 290 422 304 418 320Z"
                fill="#111827"
              />
              <path
                d="M417 318C406 310 400 298 402 290C408 294 414 306 417 318Z"
                fill="#111827"
                fillOpacity="0.85"
              />
              <path
                d="M420 318C430 309 436 297 433 289C427 294 422 306 420 318Z"
                fill="#111827"
                fillOpacity="0.85"
              />
              <circle cx="402" cy="288" r="2.2" fill="#CC0000" />
            </g>
            {/* Plant Pot */}
            <path d="M405 318H431L427 344H409L405 318Z" fill="#111827" />
            <rect x="403" y="315" width="30" height="5" rx="2.5" fill="#CC0000" />
          </g>
        </g>
      </svg>
    </div>
  );
};
