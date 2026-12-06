import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { ChessBoard } from '../components/ChessBoard';
import { ChessPieceSvg, IconArrowLeft, IconArrowRight, IconBackArrow, IconFlag, IconMenu } from '../components/Icons';
import { stockfish, toUkrainianSan, type GameRecord } from '../engine/stockfishService';

interface LocalGameScreenProps {
  userRating: number;
  unrated: boolean;
  mode: 'bullet' | 'blitz' | 'rapid';
  opponentType: 'local' | 'bot';
  onBack: () => void;
  onFinishGame: (game: GameRecord) => void;
}

const INITIAL_SECONDS: Record<'bullet' | 'blitz' | 'rapid', number> = {
  bullet: 60,
  blitz: 180,
  rapid: 600,
};

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const LocalGameScreen: React.FC<LocalGameScreenProps> = ({
  userRating,
  unrated,
  mode,
  opponentType,
  onBack,
  onFinishGame,
}) => {
  const [moves, setMoves] = useState<string[]>([]);
  const [viewIndex, setViewIndex] = useState<number>(0);
  const [autoFlip, setAutoFlip] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const [whiteSec, setWhiteSec] = useState<number>(INITIAL_SECONDS[mode]);
  const [blackSec, setBlackSec] = useState<number>(INITIAL_SECONDS[mode]);
  const historyRef = useRef<HTMLDivElement | null>(null);

  const { fen, turn, lastMove, isOver, winner, capturedByWhite, capturedByBlack, whiteAdv, blackAdv } = useMemo(() => {
    const c = new Chess();
    let last: { from: string; to: string } | null = null;
    for (let i = 0; i < viewIndex; i++) {
      const m = c.move(moves[i]);
      if (m) last = { from: m.from, to: m.to };
    }
    let w: 'win' | 'loss' | 'draw' | null = null;
    if (c.isCheckmate()) {
      w = c.turn() === 'b' ? 'win' : 'loss';
    } else if (c.isDraw()) {
      w = 'draw';
    }

    // Calculate captured pieces & material advantage
    const startCounts: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 };
    const vals: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 };
    const curW: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
    const curB: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
    for (const row of c.board()) {
      for (const cell of row) {
        if (!cell || cell.type === 'k') continue;
        if (cell.color === 'w') curW[cell.type]++;
        else curB[cell.type]++;
      }
    }
    const capW: string[] = []; // black pieces captured by White
    const capB: string[] = []; // white pieces captured by Black
    let matW = 0;
    let matB = 0;
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      matW += curW[t] * vals[t];
      matB += curB[t] * vals[t];
      const lostB = Math.max(0, startCounts[t] - curB[t]);
      const lostW = Math.max(0, startCounts[t] - curW[t]);
      for (let k = 0; k < lostB; k++) capW.push(t);
      for (let k = 0; k < lostW; k++) capB.push(t);
    }

    return {
      fen: c.fen(),
      turn: c.turn(),
      lastMove: last,
      isOver: c.isGameOver(),
      winner: w,
      capturedByWhite: capW,
      capturedByBlack: capB,
      whiteAdv: Math.max(0, matW - matB),
      blackAdv: Math.max(0, matB - matW),
    };
  }, [moves, viewIndex]);

  // Scroll move history bar to end when new moves arrive
  useEffect(() => {
    if (historyRef.current) {
      historyRef.current.scrollLeft = historyRef.current.scrollWidth;
    }
  }, [moves.length]);

  // Live ticking clock
  useEffect(() => {
    if (isOver || moves.length === 0) return;
    const id = setInterval(() => {
      if (turn === 'w') setWhiteSec((s) => Math.max(0, s - 1));
      else setBlackSec((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [turn, isOver, moves.length]);

  // Stockfish Bot automatic response when playing Black
  useEffect(() => {
    if (opponentType !== 'bot' || isOver || turn !== 'b' || viewIndex !== moves.length) return;
    let cancelled = false;
    setBotThinking(true);
    const timer = setTimeout(async () => {
      const ev = await stockfish.evaluate(fen, 6, 1);
      if (cancelled) return;
      const c = new Chess(fen);
      let played: string | null = null;
      if (ev.bestMove && ev.bestMove.length >= 4) {
        try {
          const m = c.move({
            from: ev.bestMove.slice(0, 2),
            to: ev.bestMove.slice(2, 4),
            promotion: (ev.bestMove[4] as 'q' | 'r' | 'b' | 'n') || 'q',
          });
          if (m) played = m.san;
        } catch {
          // fallback below
        }
      }
      if (!played) {
        const legal = c.moves();
        if (legal.length > 0) played = legal[0];
      }
      if (played && !cancelled) {
        setMoves((prev) => {
          const next = [...prev, played!];
          setViewIndex(next.length);
          return next;
        });
      }
      setBotThinking(false);
    }, 420);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [opponentType, isOver, turn, fen, viewIndex, moves.length]);

  const handleMove = (from: string, to: string, promotion = 'q'): boolean => {
    if (opponentType === 'bot' && (turn === 'b' || botThinking)) return false;
    const baseMoves = moves.slice(0, viewIndex);
    const c = new Chess();
    for (const san of baseMoves) c.move(san);
    try {
      const m = c.move({ from, to, promotion });
      if (!m) return false;
      const nextMoves = [...baseMoves, m.san];
      setMoves(nextMoves);
      setViewIndex(nextMoves.length);
      setMenuOpen(false);
      return true;
    } catch {
      return false;
    }
  };

  const finishWithResult = (res: 'win' | 'loss' | 'draw') => {
    const c = new Chess();
    const finalMoves = moves.length > 0 ? moves : ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'];
    for (const san of finalMoves) {
      try {
        c.move(san);
      } catch {
        break;
      }
    }
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    onFinishGame({
      id: `game-${Date.now()}`,
      opponent: opponentType === 'bot' ? 'Бот Stockfish' : 'Локальна партія',
      opponentRating: opponentType === 'bot' ? 1200 : 850,
      mode: mode,
      timeControl: mode === 'bullet' ? '1+0' : mode === 'blitz' ? '3+2' : '10+0',
      rated: !unrated,
      result: res,
      ratingDelta: unrated ? 0 : res === 'win' ? 8 : res === 'loss' ? -7 : 0,
      timestamp: `Сьогодні, ${hh}:${mm}`,
      createdAt: Date.now(),
      accuracyWhite: 84.2,
      accuracyBlack: 78.6,
      pgn: c.pgn(),
      moves: finalMoves,
    });
  };

  useEffect(() => {
    if (isOver && winner) {
      const t = setTimeout(() => finishWithResult(winner), 3000);
      return () => clearTimeout(t);
    }
  }, [isOver, winner]);

  const flipped = opponentType === 'local' && autoFlip && turn === 'b';

  return (
    <div className="screen-scroll" style={{ position: 'relative', paddingBottom: 18 }}>
      {/* Top Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="btn btn-ghost" style={{ padding: '6px 8px', minHeight: 36 }} onClick={onBack}>
          <IconBackArrow size={20} />
          <span>{opponentType === 'bot' ? 'Проти бота' : 'Локальна партія'}</span>
        </button>
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: '4px 8px',
            borderRadius: 6,
            background: 'var(--color-bg-surface)',
            color: unrated ? 'var(--color-brand-accent)' : 'var(--color-text-secondary)',
          }}
        >
          {unrated ? 'Без рейтингу' : 'З рейтингом'}
        </span>
      </div>

      {/* Chess.com-style Horizontal Move History Strip */}
      <div
        ref={historyRef}
        className="no-scrollbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          overflowX: 'auto',
          background: 'var(--color-bg-deep)',
          border: '1px solid var(--color-border-default)',
          borderRadius: 8,
          padding: '6px 10px',
          minHeight: 34,
          whiteSpace: 'nowrap',
        }}
      >
        {moves.length === 0 ? (
          <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            Історія ходів з’явиться після першого ходу…
          </span>
        ) : (
          moves.map((san, i) => {
            const ply = i + 1;
            const isActive = ply === viewIndex;
            const moveNum = Math.floor(i / 2) + 1;
            return (
              <React.Fragment key={ply}>
                {i % 2 === 0 && (
                  <span className="mono" style={{ fontSize: 11, color: 'var(--color-text-muted)', marginLeft: i > 0 ? 4 : 0 }}>
                    {moveNum}.
                  </span>
                )}
                <button
                  onClick={() => setViewIndex(ply)}
                  className="mono"
                  style={{
                    fontSize: 12,
                    padding: '2px 6px',
                    borderRadius: 4,
                    border: 'none',
                    cursor: 'pointer',
                    background: isActive ? 'var(--color-brand-primary)' : 'transparent',
                    color: isActive ? '#FFFFFF' : 'var(--color-text-secondary)',
                    fontWeight: isActive ? 700 : 500,
                  }}
                >
                  {toUkrainianSan(san)}
                </button>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* Top PlayerBar (fixed height, white advantage text, dark timer box for Black) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          height: 54,
          padding: '6px 12px',
          borderRadius: 8,
          background: 'var(--color-bg-surface)',
          border: turn === 'b' ? '1.5px solid var(--color-brand-accent)' : '1px solid var(--color-border-default)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 13, fontWeight: turn === 'b' ? 700 : 600, color: turn === 'b' ? '#FFFFFF' : 'var(--color-text-secondary)', lineHeight: '17px' }}>
            {opponentType === 'bot' ? 'Бот Stockfish (1200)' : 'Чорні (Локально)'} {botThinking ? '· думає…' : ''}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 1, height: 16, overflow: 'hidden' }}>
            {capturedByBlack.map((t, k) => (
              <ChessPieceSvg key={`${t}-${k}`} type={t} color="w" size={14} />
            ))}
            {blackAdv > 0 && (
              <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: '#FFFFFF', marginLeft: 4 }}>
                +{blackAdv}
              </span>
            )}
          </div>
        </div>
        <div
          className="mono"
          style={{
            fontSize: 15,
            fontWeight: 700,
            padding: '6px 12px',
            borderRadius: 6,
            background: turn === 'b' ? '#141311' : '#24221F',
            color: turn === 'b' ? '#FFFFFF' : '#9E9B97',
            border: '1px solid #3D3A36',
            minWidth: 74,
            textAlign: 'center',
            flexShrink: 0,
          }}
        >
          {fmtTime(blackSec)}
        </div>
      </div>

      {/* Centered Chessboard */}
      <ChessBoard fen={fen} flipped={flipped} interactive={!botThinking} lastMove={lastMove} onMove={handleMove} />

      {/* Bottom PlayerBar (fixed height, white advantage text, light timer box for White) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          height: 54,
          padding: '6px 12px',
          borderRadius: 8,
          background: 'var(--color-bg-surface)',
          border: turn === 'w' ? '1.5px solid var(--color-brand-accent)' : '1px solid var(--color-border-default)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 2, minWidth: 0 }}>
          <span style={{ fontSize: 13, fontWeight: turn === 'w' ? 700 : 600, color: turn === 'w' ? '#FFFFFF' : 'var(--color-text-secondary)', lineHeight: '17px' }}>
            Білі ({userRating}) · {turn === 'w' ? 'Ваш хід' : 'Очікування'}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 1, height: 16, overflow: 'hidden' }}>
            {capturedByWhite.map((t, k) => (
              <ChessPieceSvg key={`${t}-${k}`} type={t} color="b" size={14} />
            ))}
            {whiteAdv > 0 && (
              <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: '#FFFFFF', marginLeft: 4 }}>
                +{whiteAdv}
              </span>
            )}
          </div>
        </div>
        <div
          className="mono"
          style={{
            fontSize: 15,
            fontWeight: 700,
            padding: '6px 12px',
            borderRadius: 6,
            background: turn === 'w' ? '#FFFFFF' : '#9E9B97',
            color: '#161A16',
            minWidth: 74,
            textAlign: 'center',
            flexShrink: 0,
          }}
        >
          {fmtTime(whiteSec)}
        </div>
      </div>

      <div style={{ flex: 1 }} />

      {/* Popover Menu "Ще" */}
      {menuOpen && (
        <div
          style={{
            position: 'absolute',
            left: 16,
            bottom: 76,
            width: 248,
            background: 'var(--color-bg-surface)',
            border: '1.5px solid var(--color-brand-accent)',
            borderRadius: 12,
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            boxShadow: '0 12px 32px rgba(0,0,0,0.55)',
            zIndex: 20,
            animation: 'popIn 160ms ease',
          }}
        >
          {opponentType === 'local' && (
            <>
              <div
                onClick={() => setAutoFlip((v) => !v)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
              >
                <span style={{ fontSize: 13, fontWeight: 500 }}>Обертати дошку</span>
                <div className={`toggle-track ${autoFlip ? 'on' : ''}`} style={{ width: 38, height: 20 }}>
                  <div
                    className="toggle-thumb"
                    style={{ width: 14, height: 14, transform: autoFlip ? 'translateX(18px)' : 'none' }}
                  />
                </div>
              </div>
              <div style={{ height: 1, background: 'var(--color-border-default)' }} />
            </>
          )}
          <button
            onClick={() => finishWithResult('win')}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-brand-accent)',
              fontSize: 13,
              fontWeight: 600,
              textAlign: 'left',
              cursor: 'pointer',
              padding: '4px 0',
            }}
          >
            Завершити партію → Аналіз
          </button>
          <button
            onClick={() => finishWithResult('loss')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'none',
              border: 'none',
              color: 'var(--color-semantic-error)',
              fontSize: 13,
              fontWeight: 600,
              textAlign: 'left',
              cursor: 'pointer',
              padding: '4px 0',
            }}
          >
            <IconFlag size={16} color="#F87171" />
            <span>Здатися</span>
          </button>
        </div>
      )}

      {/* Chess.com-style Bottom Bar */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
        <button
          className="btn btn-secondary"
          style={{ borderColor: menuOpen ? 'var(--color-brand-accent)' : undefined }}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <IconMenu size={18} />
          <span>Ще</span>
        </button>
        <button
          className="btn btn-secondary"
          disabled={viewIndex <= 0}
          onClick={() => setViewIndex((i) => Math.max(0, i - 1))}
          aria-label="Хід назад"
        >
          <IconArrowLeft size={22} />
        </button>
        <button
          className="btn btn-secondary"
          disabled={viewIndex >= moves.length}
          onClick={() => setViewIndex((i) => Math.min(moves.length, i + 1))}
          aria-label="Хід вперед"
        >
          <IconArrowRight size={22} />
        </button>
      </div>
    </div>
  );
};
