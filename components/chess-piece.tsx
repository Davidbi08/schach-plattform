type PieceColor = "w" | "b";
type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

/** Shared detailed piece design for every board and promotion picker. */
export function ChessPieceIcon({ color, type }: { color: PieceColor; type: PieceType }) {
  return <TacticsChessPieceIcon color={color} type={type} />;
}

export function TacticsChessPieceIcon({ color, type }: { color: PieceColor; type: PieceType }) {
  const white = color === "w";
  const fill = white ? "#fffdf7" : "#090a0c";
  const shade = white ? "#ded8c9" : "#202328";
  const highlight = white ? "#ffffff" : "#343940";
  const stroke = white ? "#111214" : "#b9b3a5";
  const gold = "#c4a65c";

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-[88%] w-[88%] shrink-0 overflow-visible drop-shadow-[0_3px_2px_rgba(0,0,0,0.42)]">
      <g stroke={stroke} strokeWidth={white ? 2.8 : 1.8} strokeLinejoin="round" strokeLinecap="round">
        {type === "k" && <>
          <path d="M47 5h6v9h8v6h-8v8h-6v-8h-8v-6h8z" fill={fill} />
          <path d="M50 7v17" fill="none" stroke={highlight} strokeWidth="1.8" />
          <path d="M39 34c0-7 5-11 11-11s11 4 11 11l-3 7 7 7-5 18H40l-5-18 7-7z" fill={fill} />
          <path d="M39 39h22M38 51h24M41 59h18" fill="none" stroke={shade} strokeWidth="1.8" />
          <path d="M44 43h12l-2 5h-8z" fill={shade} />
          <path d="m50 51 3 3-3 4-3-4z" fill={gold} stroke={stroke} strokeWidth="1.2" />
        </>}
        {type === "q" && <>
          <path d="m29 22 9 10 4-15 8 13 8-13 4 15 9-10-4 22H33z" fill={fill} />
          <circle cx="29" cy="20" r="3" fill={gold} /><circle cx="42" cy="15" r="3" fill={gold} />
          <circle cx="58" cy="15" r="3" fill={gold} /><circle cx="71" cy="20" r="3" fill={gold} />
          <path d="M36 45c0-6 6-10 14-10s14 4 14 10l5 20H31z" fill={fill} />
          <path d="M37 49h26M39 56h22M41 62h18" fill="none" stroke={shade} strokeWidth="1.8" />
          <path d="m50 38 3 4-3 4-3-4z" fill={gold} stroke={stroke} strokeWidth="1.2" />
        </>}
        {type === "r" && <>
          <path d="M28 16h10v9h7v-9h10v9h7v-9h10v23H28z" fill={fill} />
          <path d="M33 20v13M50 20v13M67 20v13" fill="none" stroke={highlight} strokeWidth="1.8" />
          <path d="M32 39h36l-4 8H36z" fill={shade} />
          <path d="M36 47h28l-3 18H39z" fill={fill} />
          <path d="M43 49v14M57 49v14M37 55h26" fill="none" stroke={shade} strokeWidth="1.8" />
          <path d="M40 43h20" fill="none" stroke={gold} strokeWidth="1.8" />
        </>}
        {type === "b" && <>
          <path d="M50 11c-8 9-17 17-17 29 0 8 4 14 11 18l-8 8h28l-8-8c7-4 11-10 11-18 0-12-9-20-17-29z" fill={fill} />
          <path d="M50 17c-4 7-10 12-12 20 4-4 8-8 12-11 4 3 8 7 12 11-2-8-8-13-12-20z" fill={highlight} stroke="none" />
          <path d="m43 29 14 20" fill="none" stroke={gold} strokeWidth="2.2" />
          <path d="M39 59h22M42 63l-4 4M58 63l4 4" fill="none" stroke={shade} strokeWidth="1.8" />
        </>}
        {type === "n" && <>
          <path d="M30 66c4-6 5-12 1-18-4-7-2-14 6-18l7-2c2-8 8-15 17-20l8 12c8 2 14 9 15 17l-5 29H30z" fill={fill} />
          <path d="M45 31c4-7 9-12 15-16l5 9c-8 3-13 8-16 15z" fill={shade} />
          <path d="m47 32 13 6-13 4z" fill={highlight} />
          <circle cx="63" cy="39" r="2.3" fill={gold} stroke={stroke} strokeWidth="1" />
          <path d="M37 49c5 7 12 11 20 12M34 56c5 6 10 9 17 11M32 62c4 4 8 6 13 7" fill="none" stroke={shade} strokeWidth="1.8" />
        </>}
        {type === "p" && <>
          <circle cx="50" cy="25" r="11" fill={fill} />
          <path d="M44 21c2-3 5-4 8-4" fill="none" stroke={highlight} strokeWidth="1.8" />
          <path d="M43 37h14l4 12 8 16H31l8-16z" fill={fill} />
          <path d="M42 42h16M39 51h22M35 59h30" fill="none" stroke={shade} strokeWidth="1.8" />
          <path d="M44 39h12" fill="none" stroke={gold} strokeWidth="1.8" />
        </>}
        <path d="M35 65h30l4 8c0 4 8 4 11 8l2 7H18l2-7c3-4 11-4 11-8z" fill={fill} />
        <path d="M29 80h42M24 85h52" fill="none" stroke={shade} strokeWidth="2" />
        <path d="M22 89h56l-3 5H25z" fill={shade} />
        <path d="M30 77h40" fill="none" stroke={gold} strokeWidth="1.6" />
      </g>
    </svg>
  );
}
