import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { ChessPieceSvg, IconLoseCrown, IconWinCrown } from './Icons';

export interface BoardArrowSpec {
  from: string;
  to: string;
  variant: 'best' | 'retry' | 'error';
}

interface ChessBoardProps {
  fen: string;
  flipped?: boolean;
  interactive?: boolean;
  lastMove?: { from: string; to: string } | null;
  highlightColor?: 'default' | 'retry' | 'error';
  arrows?: BoardArrowSpec[];
  onMove?: (from: string, to: string, promotion?: string) => boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToCoords(sq: string, flipped: boolean): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  flipped = false,
  interactive = true,
  lastMove = null,
  highlightColor = 'default',
  arrows = [],
  onMove,
}) => {
  const [selected, setSelected] = useState<Square | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (!selected || !interactive) return new Set<string>();
    const moves = chess.moves({ square: selected, verbose: true });
    return new Set(moves.map((m) => m.to));
  }, [chess, selected, interactive]);

  const handleSquareClick = (sq: Square) => {
    if (!interactive) return;

    if (selected && legalTargets.has(sq)) {
      const moved = onMove?.(selected, sq, 'q');
      setSelected(null);
      if (moved) return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === chess.turn()) {
      setSelected(selected === sq ? null : sq);
    } else {
      setSelected(null);
    }
  };

  const isCheckmate = chess.isCheckmate();
  const loseKingColor = isCheckmate ? chess.turn() : null;
  const winKingColor = loseKingColor ? (loseKingColor === 'w' ? 'b' : 'w') : null;

  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;

  const hiFromBg =
    highlightColor === 'error'
      ? '#FCA5A5'
      : highlightColor === 'retry'
        ? '#FEF08A'
        : '#F6F669';
  const hiToBg =
    highlightColor === 'error'
      ? '#EF4444'
      : highlightColor === 'retry'
        ? '#FFC800'
        : '#BACA2B';

  const arrowColorMap: Record<BoardArrowSpec['variant'], string> = {
    best: '#38BDF8',
    retry: '#FFC800',
    error: '#EF4444',
  };

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 364,
        aspectRatio: '1 / 1',
        margin: '0 auto',
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)',
        userSelect: 'none',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(8, 1fr)',
          gridTemplateRows: 'repeat(8, 1fr)',
          width: '100%',
          height: '100%',
        }}
      >
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const piece = chess.get(sq);
            const isLight = (FILES.indexOf(file) + RANKS.indexOf(rank)) % 2 === 0;
            let bg = isLight ? 'var(--color-board-light)' : 'var(--color-board-dark)';
            if (lastMove?.from === sq) bg = hiFromBg;
            if (lastMove?.to === sq) bg = hiToBg;
            if (selected === sq) bg = '#F6F669';

            const isTarget = legalTargets.has(sq);

            return (
              <div
                key={sq}
                onClick={() => handleSquareClick(sq)}
                style={{
                  position: 'relative',
                  background: bg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: interactive ? 'pointer' : 'default',
                }}
              >
                {/* Coordinates on edges */}
                {fIdx === 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 2,
                      left: 3,
                      fontSize: 9,
                      fontWeight: 700,
                      color: isLight ? '#769656' : '#EEEED2',
                      lineHeight: 1,
                    }}
                  >
                    {rank}
                  </span>
                )}
                {rIdx === 7 && (
                  <span
                    style={{
                      position: 'absolute',
                      bottom: 2,
                      right: 3,
                      fontSize: 9,
                      fontWeight: 700,
                      color: isLight ? '#769656' : '#EEEED2',
                      lineHeight: 1,
                    }}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move indicator */}
                {isTarget && !piece && (
                  <div
                    style={{
                      width: '30%',
                      height: '30%',
                      borderRadius: '50%',
                      background: 'rgba(0, 0, 0, 0.24)',
                    }}
                  />
                )}
                {isTarget && piece && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 2,
                      borderRadius: '50%',
                      border: '3px solid rgba(0, 0, 0, 0.28)',
                    }}
                  />
                )}

                {piece && (
                  <div className={lastMove?.to === sq ? 'piece-arrive' : undefined}>
                    <ChessPieceSvg type={piece.type} color={piece.color} size={38} />
                  </div>
                )}

                {isCheckmate && piece?.type === 'k' && (
                  <div
                    style={{
                      position: 'absolute',
                      top: 1,
                      right: 1,
                      zIndex: 5,
                      pointerEvents: 'none',
                      filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.75))',
                    }}
                  >
                    {piece.color === winKingColor ? <IconWinCrown size={18} /> : <IconLoseCrown size={18} />}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Crisp White-Outlined SVG Board Arrows (BoardArrow Component Set) */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
          }}
        >
          {arrows.map((ar, idx) => {
            if (!ar.from || !ar.to || ar.from.length < 2 || ar.to.length < 2) return null;
            const p1 = squareToCoords(ar.from, flipped);
            const p2 = squareToCoords(ar.to, flipped);
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.hypot(dx, dy) || 1;
            const ux = dx / len;
            const uy = dy / len;
            const tipX = p2.x - ux * 10;
            const tipY = p2.y - uy * 10;
            const endX = p2.x - ux * 36;
            const endY = p2.y - uy * 36;
            const px = -uy;
            const py = ux;
            const headPts = `${tipX},${tipY} ${endX + px * 22},${endY + py * 22} ${endX - px * 22},${endY - py * 22}`;
            const col = arrowColorMap[ar.variant];

            return (
              <g key={`${ar.from}-${ar.to}-${idx}`} opacity={0.94}>
                {/* White outline */}
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={endX}
                  y2={endY}
                  stroke="#FFFFFF"
                  strokeWidth="26"
                  strokeLinecap="round"
                />
                <polygon
                  points={headPts}
                  fill="#FFFFFF"
                  stroke="#FFFFFF"
                  strokeWidth="8"
                  strokeLinejoin="round"
                />
                {/* Inner colored arrow */}
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={endX}
                  y2={endY}
                  stroke={col}
                  strokeWidth="18"
                  strokeLinecap="round"
                />
                <polygon points={headPts} fill={col} />
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};
