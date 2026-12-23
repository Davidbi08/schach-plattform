type PieceColor = "w" | "b";
type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

/** Shared detailed piece design for every board and promotion picker. */
export function ChessPieceIcon({ color, type }: { color: PieceColor; type: PieceType }) {
  return <TacticsChessPieceIcon color={color} type={type} />;
}

export function TacticsChessPieceIcon({ color, type }: { color: PieceColor; type: PieceType }) {
  const white = color === "w";
  const fill = white ? "#f4f0e5" : "#171a1e";
  const shadow = white ? "#c9c0ad" : "#292e34";
  const highlight = white ? "#fffdf7" : "#3d434a";
  const stroke = white ? "#28251f" : "#e8e0d1";
  const gold = "#c2a15a";

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-[88%] w-[88%] shrink-0 overflow-visible drop-shadow-[0_3px_2px_rgba(0,0,0,0.42)]">
      <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
        {type === "k" && <>
          <path d="M47 4h6v8h8v5h-8v8h-6v-8h-8v-5h8z" fill={fill} />
          <path d="M48 5h2v17h-2z" fill={highlight} stroke="none" />
          <path d="M34 35c0-7 6-12 12-13v-3h8v3c7 1 12 6 12 13l-3 7 8 8-5 18H34l-5-18 8-8z" fill={fill} />
          <path d="M38 39c1-7 5-11 12-12M37 54l3 11M63 54l-3 11" fill="none" stroke={highlight} strokeWidth="1.5" />
          <path d="M42 43h16l-2 5H44z" fill={shadow} stroke="none" />
          <path d="m50 51 3 3-3 4-3-4z" fill={gold} stroke={stroke} strokeWidth="1" />
          <path d="M38 67h24v4H38z" fill={shadow} />
        </>}
        {type === "q" && <>
          <path d="m28 22 10 11 5-19 7 17 7-17 5 19 10-11-5 25H33z" fill={fill} />
          <circle cx="28" cy="20" r="3.5" fill={gold} /><circle cx="43" cy="12" r="3.5" fill={gold} />
          <circle cx="50" cy="29" r="3" fill={gold} /><circle cx="57" cy="12" r="3.5" fill={gold} /><circle cx="72" cy="20" r="3.5" fill={gold} />
          <path d="M35 33 41 39l-2 5M65 33l-6 6 2 5" fill="none" stroke={highlight} strokeWidth="1.5" />
          <path d="M34 47h32l4 20H30z" fill={fill} />
          <path d="M35 51h30M37 58h26M40 64h20" fill="none" stroke={shadow} strokeWidth="1.4" />
          <path d="M42 47h16l-2 5H44z" fill={shadow} />
          <path d="m50 54 3 3-3 4-3-4z" fill={gold} stroke={stroke} strokeWidth="1" />
        </>}
        {type === "r" && <>
          <path d="M27 15h11v9h7v-9h10v9h7v-9h11v23H27z" fill={fill} />
          <path d="M31 19h4v13M48 19h3v13M65 19h4v13" fill="none" stroke={highlight} strokeWidth="1.5" />
          <path d="M31 38h38l-3 7H34z" fill={shadow} />
          <path d="M34 45h32l-4 21H38z" fill={fill} />
          <path d="M40 48v15M50 48v15M60 48l-2 15" fill="none" stroke={shadow} strokeWidth="1.5" />
          <path d="M36 53h28M35 59h30" fill="none" stroke={highlight} strokeWidth="1.3" />
          <path d="M40 41h20" fill="none" stroke={gold} strokeWidth="1.7" />
        </>}
        {type === "b" && <>
          <path d="M50 10c-7 8-18 17-18 29 0 9 5 15 13 19l-9 8h28l-9-8c8-4 13-10 13-19 0-12-11-21-18-29z" fill={fill} />
          <path d="M50 15c-5 7-12 14-13 22 3-6 8-11 13-16 5 5 10 10 13 16-1-8-8-15-13-22z" fill={highlight} stroke="none" />
          <path d="m43 28 14 21" fill="none" stroke={gold} strokeWidth="2.4" />
          <path d="M38 58h24M42 61l-4 4M58 61l4 4" fill="none" stroke={shadow} strokeWidth="1.5" />
          <path d="M39 42c2 6 6 10 11 12 5-2 9-6 11-12" fill="none" stroke={highlight} strokeWidth="1.4" />
        </>}
        {type === "n" && <>
          <path d="M29 68c4-7 5-13 1-19-5-7-3-14 4-19l7-3c2-9 8-16 19-21l8 12c8 2 14 8 16 17l-5 33H29z" fill={fill} />
          <path d="M43 29c4-8 9-13 16-17l6 9c-9 3-14 9-17 17z" fill={shadow} />
          <path d="m46 31 14 7-14 4z" fill={highlight} />
          <path d="M62 36c4 0 7 2 9 5" fill="none" stroke={gold} strokeWidth="1.5" />
          <circle cx="62" cy="39" r="2.2" fill={gold} stroke={stroke} strokeWidth="1" />
          <path d="M38 48c6 7 11 10 19 11M35 53c5 7 11 10 18 12M32 58c4 6 9 9 15 11" fill="none" stroke={shadow} strokeWidth="1.5" />
          <path d="M33 45c-1 7 2 13 8 17" fill="none" stroke={highlight} strokeWidth="1.4" />
        </>}
        {type === "p" && <>
          <circle cx="50" cy="26" r="12" fill={fill} />
          <path d="M43 20c2-3 5-4 8-4" fill="none" stroke={highlight} strokeWidth="1.7" />
          <circle cx="46" cy="24" r="1.2" fill={gold} stroke="none" />
          <path d="M44 38h12l4 11 10 17H30l10-17z" fill={fill} />
          <path d="M42 43h16M39 51h22M35 59h30" fill="none" stroke={shadow} strokeWidth="1.5" />
          <path d="M44 40h12" fill="none" stroke={gold} strokeWidth="1.7" />
        </>}
        <path d="M34 66h32l5 7-4 5H33l-4-5z" fill={shadow} />
        <path d="M29 78h42l5 5v4H24v-4z" fill={fill} />
        <path d="M23 87h54l2 5H21z" fill={shadow} />
        <path d="M31 77h38M26 84h48" fill="none" stroke={gold} strokeWidth="1.4" />
        <path d="M27 89h46" fill="none" stroke={highlight} strokeWidth="1.2" />
      </g>
    </svg>
  );
}
