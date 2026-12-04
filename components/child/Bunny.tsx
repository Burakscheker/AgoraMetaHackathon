import type { BunnyFace } from "@/lib/labels";

interface BunnyProps {
  face: BunnyFace;
  thinking?: boolean;
  talking?: boolean;
  className?: string;
}

const FUR = "#fff7f0";
const FUR_SHADE = "#f3e3d6";
const LINE = "#d9c2b2";
const PINK = "#ffc2d1";
const PINK_DEEP = "#ff8fab";
const INK = "#3b2b2b";

/** Hand-drawn plush bunny. Pose and mouth follow `face`, `thinking` and `talking`. */
export function Bunny({ face, thinking = false, talking = false, className }: BunnyProps) {
  const motion = thinking ? "bunny-think" : talking ? "bunny-talk" : "bunny-idle";

  return (
    <svg
      viewBox="0 0 300 370"
      className={className}
      role="img"
      aria-label={thinking ? "Pamuk düşünüyor" : "Pamuk"}
    >
      <ellipse cx="150" cy="356" rx="105" ry="10" fill="#000" opacity="0.07" />
      <g className={motion}>
        {/* ears */}
        <g className="ear ear-left">
          <ellipse cx="112" cy="78" rx="27" ry="72" transform="rotate(-12 112 78)" fill={FUR} stroke={LINE} strokeWidth="3" />
          <ellipse cx="112" cy="84" rx="13" ry="52" transform="rotate(-12 112 84)" fill={PINK} />
        </g>
        <g className="ear ear-right">
          <path
            d="M176 132 C 168 70, 190 18, 214 26 C 238 34, 232 78, 206 104 C 222 112, 238 126, 236 140 Z"
            fill={FUR}
            stroke={LINE}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path d="M188 120 C 184 78, 198 42, 212 44 C 224 48, 220 80, 200 104 Z" fill={PINK} />
          {/* bow */}
          <g transform="translate(206 120)">
            <path d="M0 0 L -18 -12 L -18 12 Z" fill={PINK_DEEP} />
            <path d="M0 0 L 18 -12 L 18 12 Z" fill={PINK_DEEP} />
            <circle r="6" fill="#ff6f96" />
          </g>
        </g>

        {/* body */}
        <ellipse cx="150" cy="275" rx="86" ry="74" fill={FUR} stroke={LINE} strokeWidth="3" />
        <ellipse cx="150" cy="288" rx="52" ry="48" fill="#fffdfb" />
        <path d="M150 242 V 334" stroke={LINE} strokeWidth="2" strokeDasharray="5 6" strokeLinecap="round" fill="none" />
        <path
          d="M171 266 c -6 -9 -20 -4 -14 8 l 14 12 l 14 -12 c 6 -12 -8 -17 -14 -8 Z"
          fill={PINK_DEEP}
          opacity="0.85"
        />

        {/* arms */}
        <ellipse cx="78" cy="268" rx="20" ry="32" transform="rotate(20 78 268)" fill={FUR} stroke={LINE} strokeWidth="3" />
        <ellipse cx="222" cy="268" rx="20" ry="32" transform="rotate(-20 222 268)" fill={FUR} stroke={LINE} strokeWidth="3" />

        {/* feet */}
        {[104, 196].map((x) => (
          <g key={x}>
            <ellipse cx={x} cy="340" rx="34" ry="19" fill={FUR} stroke={LINE} strokeWidth="3" />
            <ellipse cx={x} cy="342" rx="12" ry="8" fill={PINK} />
            <circle cx={x - 13} cy="331" r="4" fill={PINK} />
            <circle cx={x} cy="328" r="4" fill={PINK} />
            <circle cx={x + 13} cy="331" r="4" fill={PINK} />
          </g>
        ))}

        {/* head */}
        <g className={face === "curious" && !thinking ? "head-tilt" : undefined}>
          <ellipse cx="150" cy="168" rx="90" ry="76" fill={FUR} stroke={LINE} strokeWidth="3" />
          <ellipse cx="150" cy="196" rx="44" ry="28" fill="#fffdfb" />
          <path d="M72 150 q 10 -30 40 -44" stroke={FUR_SHADE} strokeWidth="6" strokeLinecap="round" fill="none" />

          <ellipse cx="96" cy="196" rx="16" ry="10" fill={PINK} opacity="0.7" />
          <ellipse cx="204" cy="196" rx="16" ry="10" fill={PINK} opacity="0.7" />

          <Eyes face={face} thinking={thinking} />

          {/* nose */}
          <path d="M141 181 q 9 -6 18 0 q -3 8 -9 9 q -6 -1 -9 -9 Z" fill={PINK_DEEP} />
          <Mouth face={face} talking={talking} />
        </g>
      </g>
    </svg>
  );
}

function Eyes({ face, thinking }: { face: BunnyFace; thinking: boolean }) {
  if (face === "happy" && !thinking) {
    return (
      <g stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M106 168 q 12 -14 24 0" />
        <path d="M170 168 q 12 -14 24 0" />
      </g>
    );
  }
  const lookUp = thinking ? -5 : 0;
  return (
    <g>
      {face === "caring" && (
        <g stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" opacity="0.8">
          <path d="M104 142 q 12 -2 22 -10" />
          <path d="M174 132 q 10 8 22 10" />
        </g>
      )}
      {face === "curious" && !thinking && (
        <path d="M172 136 q 12 -8 24 -2" stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" opacity="0.8" />
      )}
      <g className="eyes">
        <ellipse cx="118" cy={165 + lookUp} rx="10" ry="13" fill={INK} />
        <ellipse cx="182" cy={165 + lookUp} rx="10" ry="13" fill={INK} />
        <circle cx="122" cy={159 + lookUp} r="4" fill="#fff" />
        <circle cx="186" cy={159 + lookUp} r="4" fill="#fff" />
        <circle cx="115" cy={170 + lookUp} r="1.8" fill="#fff" />
        <circle cx="179" cy={170 + lookUp} r="1.8" fill="#fff" />
      </g>
    </g>
  );
}

function Mouth({ face, talking }: { face: BunnyFace; talking: boolean }) {
  if (talking) {
    return (
      <g>
        <ellipse className="mouth-talk" cx="150" cy="203" rx="9" ry="8" fill="#e5687f" />
      </g>
    );
  }
  if (face === "curious") {
    return <ellipse cx="150" cy="204" rx="5" ry="6" fill="#e5687f" />;
  }
  if (face === "caring") {
    return <path d="M140 202 q 10 6 20 0" stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" />;
  }
  return (
    <path
      d="M136 196 q 7 10 14 0 q 7 10 14 0"
      stroke={INK}
      strokeWidth="3.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  );
}
