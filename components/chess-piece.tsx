type PieceColor = "w" | "b";
type PieceType = "k" | "q" | "r" | "b" | "n" | "p";
type PieceProps = { color: PieceColor; type: PieceType };

function ChessPieceArt({ color, type }: PieceProps) {
  const white = color === "w";
  const fill = white ? "#fffdf7" : "#090a0d";
  const outline = white ? "#111214" : "#f4f1e8";
  const detail = white ? "#79766f" : "#a8a49b";

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-[88%] w-[88%] shrink-0 overflow-visible drop-shadow-[0_2px_1px_rgba(0,0,0,0.34)]">
      <g fill={fill} stroke={outline} strokeWidth={white ? 3 : 2.2} strokeLinejoin="round" strokeLinecap="round">
        {type === "k" && <>
          <path d="M47 5h6v9h8v6h-8v8h-6v-8h-8v-6h8z" />
          <path d="M50 8v16" fill="none" stroke={detail} strokeWidth="1.8" />
          <path d="M50 27c-9 0-15 6-14 14l-7 7 7 8-5 11h38l-5-11 7-8-7-7c1-8-5-14-14-14z" />
          <path d="M39 42h22M38 52h24M41 61h18" fill="none" stroke={detail} strokeWidth="1.8" />
          <path d="m50 43 3 4-3 4-3-4z" fill={detail} stroke="none" />
        </>}
        {type === "q" && <>
          <path d="m29 23 9 9 4-16 8 14 8-14 4 16 9-9-5 23H34z" />
          <circle cx="29" cy="21" r="3.2" />
          <circle cx="42" cy="15" r="3.2" />
          <circle cx="58" cy="15" r="3.2" />
          <circle cx="71" cy="21" r="3.2" />
          <path d="M36 47c2-7 8-10 14-10s12 3 14 10l4 18H32z" />
          <path d="M38 51h24M40 58h20M43 63h14" fill="none" stroke={detail} strokeWidth="1.8" />
          <path d="m50 41 3 3-3 4-3-4z" fill={detail} stroke="none" />
        </>}
        {type === "r" && <>
          <path d="M27 16h11v9h7v-9h10v9h7v-9h11v23H27z" />
          <path d="M32 20v13M50 20v13M68 20v13" fill="none" stroke={detail} strokeWidth="1.8" />
          <path d="M32 39h36l-4 7H36z" />
          <path d="M37 46h26l-3 20H40z" />
          <path d="M44 49v14M56 49v14M38 56h24" fill="none" stroke={detail} strokeWidth="1.8" />
        </>}
        {type === "b" && <>
          <path d="M50 10c-7 7-16 15-16 27 0 8 4 13 11 17l-8 11h26l-8-11c7-4 11-9 11-17 0-12-9-20-16-27z" />
          <path d="M50 16v8M40 37h20" fill="none" stroke={detail} strokeWidth="1.8" />
          <path d="m43 28 14 20" fill="none" stroke={outline} strokeWidth="4" />
          <path d="m43 28 14 20" fill="none" stroke={detail} strokeWidth="1.4" />
        </>}
        {type === "n" && <>
          <path d="M29 66c4-7 5-13 1-19-4-7-2-14 6-18l8-2c2-9 8-16 18-21l8 13c8 2 13 8 14 17l-5 30H29z" />
          <path d="M45 30c4-8 10-13 17-17l5 9c-9 3-14 8-17 16z" fill={detail} stroke="none" />
          <path d="m47 31 14 7-14 4z" fill={fill} />
          <circle cx="63" cy="39" r="2.4" fill={detail} stroke="none" />
          <path d="M36 50c6 7 12 10 21 12M33 57c5 6 11 9 18 11" fill="none" stroke={detail} strokeWidth="1.8" />
        </>}
        {type === "p" && <>
          <circle cx="50" cy="25" r="11" />
          <path d="M43 21c2-3 5-4 8-4" fill="none" stroke={detail} strokeWidth="1.8" />
          <path d="M43 37h14l4 12 9 16H30l9-16z" />
          <path d="M42 43h16M39 51h22M35 59h30" fill="none" stroke={detail} strokeWidth="1.8" />
        </>}
        <path d="M35 65h30l4 8c0 4 8 4 11 8l2 7H18l2-7c3-4 11-4 11-8z" />
        <path d="M29 79h42M24 85h52" fill="none" stroke={detail} strokeWidth="2" />
        <path d="M22 88h56l-4 7H26z" />
      </g>
    </svg>
  );
}

export function ChessPieceIcon(props: PieceProps) {
  return <ChessPieceArt {...props} />;
}

export function TacticsChessPieceIcon(props: PieceProps) {
  return <ChessPieceArt {...props} />;
}
