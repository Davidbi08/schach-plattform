import Image from "next/image";

type PieceColor = "w" | "b";
type PieceType = "k" | "q" | "r" | "b" | "n" | "p";
type PieceProps = { color: PieceColor; type: PieceType };

function ChessPieceImage({ color, type }: PieceProps) {
  const pieceCode = `${color}${type.toUpperCase()}`;

  return (
    <Image
      src={`/chess-pieces/merida/${pieceCode}.svg`}
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      unoptimized
      className="block h-[88%] w-[88%] shrink-0 object-contain"
    />
  );
}

export function ChessPieceIcon(props: PieceProps) {
  return <ChessPieceImage {...props} />;
}

export function TacticsChessPieceIcon(props: PieceProps) {
  return <ChessPieceImage {...props} />;
}
