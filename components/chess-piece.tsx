type PieceColor = "w" | "b";
type PieceType = "k" | "q" | "r" | "b" | "n" | "p";

/** Compact Staunton-style pieces with a shared baseline and centered view box. */
export function ChessPieceIcon({ color, type }: { color: PieceColor; type: PieceType }) {
  const white = color === "w";
  const fill = white ? "#fffdf7" : "#050505";
  const stroke = white ? "#050505" : "#fffdf7";

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-[84%] w-[84%] shrink-0 overflow-visible drop-shadow-[0_2px_1px_rgba(15,23,42,0.4)]">
      <g fill={fill} stroke={stroke} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        {type === "k" && <>
          <path d="M47 7h6v8h8v6h-8v8h-6v-8h-8v-6h8z" />
          <path d="M39 34c0-8 5-12 11-12s11 4 11 12l-4 8 8 28H35l8-28z" />
          <path d="M31 71h38v7H31zM24 82h52v8H24z" />
        </>}
        {type === "q" && <>
          <path d="M28 31l11 10 11-23 11 23 11-10-5 34H33z" />
          <circle cx="27" cy="25" r="5" /><circle cx="50" cy="14" r="5" /><circle cx="73" cy="25" r="5" />
          <path d="M35 68h30l7 8H28zM23 82h54v8H23z" />
        </>}
        {type === "r" && <>
          <path d="M29 19h11v10h7V19h7v10h7V19h11v19H29z" />
          <path d="M34 41h32l-4 27H38z" />
          <path d="M30 71h40v7H30zM23 82h54v8H23z" />
        </>}
        {type === "b" && <>
          <path d="M50 14c-6 9-17 16-17 28 0 8 5 14 12 17l-9 9h28l-9-9c7-3 12-9 12-17 0-12-11-19-17-28z" />
          <path d="M43 33l14 18" fill="none" stroke={stroke} strokeWidth="4" />
          <path d="M32 71h36v7H32zM24 82h52v8H24z" />
        </>}
        {type === "n" && <>
          <path d="M30 69c4-7 5-12 1-18-5-8-1-15 7-18-2-8 2-16 10-21l9 12c10 1 18 8 20 18l-3 27H30z" />
          <path d="M44 29l11 7-13 2z" />
          <circle cx="59" cy="40" r="2.5" fill={stroke} stroke="none" />
          <path d="M31 71h39v7H31zM23 82h54v8H23z" />
        </>}
        {type === "p" && <>
          <circle cx="50" cy="28" r="12" />
          <path d="M43 41h14l5 12 9 15H29l9-15z" />
          <path d="M32 71h36v7H32zM24 82h52v8H24z" />
        </>}
      </g>
    </svg>
  );
}

export function TacticsChessPieceIcon({ color, type }: { color: PieceColor; type: PieceType }) {
  const white = color === "w";
  const fill = white ? "#f4f1e8" : "#111315";
  const stroke = white ? "#202326" : "#e8e4da";

  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true" className="block h-[88%] w-[88%] shrink-0 overflow-visible drop-shadow-[0_3px_2px_rgba(0,0,0,0.42)]">
      <g fill={fill} stroke={stroke} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        {type === "k" && <>
          <path d="M47 5h6v10h10v6H53v10h-6V21H37v-6h10z" />
          <path d="M34 38c0-10 7-16 16-16s16 6 16 16l-5 12 9 19H30l9-19z" />
          <path d="M27 72h46v7H27zM20 83h60v8H20z" />
        </>}
        {type === "q" && <>
          <path d="m27 28 12 11 11-22 11 22 12-11-5 38H32z" />
          <circle cx="27" cy="23" r="4.5" /><circle cx="50" cy="13" r="4.5" /><circle cx="73" cy="23" r="4.5" />
          <path d="M32 69h36l7 8H25zM19 83h62v8H19z" />
        </>}
        {type === "r" && <>
          <path d="M26 17h12v10h8V17h8v10h8V17h12v23H26z" />
          <path d="M32 43h36l-5 24H37z" />
          <path d="M28 70h44v8H28zM20 83h60v8H20z" />
        </>}
        {type === "b" && <>
          <path d="M50 12c-8 9-18 17-18 29 0 9 5 15 13 19l-10 8h30l-10-8c8-4 13-10 13-19 0-12-10-20-18-29z" />
          <path d="m44 31 12 17" fill="none" stroke={stroke} strokeWidth="3.5" />
          <path d="M31 70h38v8H31zM20 83h60v8H20z" />
        </>}
        {type === "n" && <>
          <path d="M27 69c5-7 6-14 1-21-5-8-1-16 8-20 1-10 7-17 18-22l8 13c10 2 17 10 18 20l-4 30H27z" />
          <path d="m42 30 15 7-15 4z" />
          <circle cx="61" cy="40" r="2.2" fill={stroke} stroke="none" />
          <path d="M28 71h44v7H28zM20 83h60v8H20z" />
        </>}
        {type === "p" && <>
          <circle cx="50" cy="27" r="12" />
          <path d="M43 40h14l5 13 11 15H27l11-15z" />
          <path d="M31 70h38v8H31zM20 83h60v8H20z" />
        </>}
      </g>
      <path d="M25 87h50" fill="none" stroke="#d4af37" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
