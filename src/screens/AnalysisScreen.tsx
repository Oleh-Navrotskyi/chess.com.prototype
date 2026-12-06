import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { type BoardArrowSpec, ChessBoard } from '../components/ChessBoard';
import {
  ChessPieceSvg,
  IconArrowLeft,
  IconArrowRight,
  IconBackArrow,
  IconCheck,
  IconHandPointer,
  IconLoading,
  IconManualAnalysis,
  IconRetry,
} from '../components/Icons';
import {
  type AnalyzedMove,
  type EngineLine,
  type GameRecord,
  analyzeGameMoves,
  evalToWhitePercent,
  formatEval,
  stockfish,
  toUkrainianSan,
} from '../engine/stockfishService';

interface AnalysisScreenProps {
  game: GameRecord;
  showArrows: boolean;
  showCoachmark: boolean;
  analyzeOpponentMoves: boolean;
  autoSkipBestMoves: boolean;
  onDisableCoachmark: () => void;
  onBack: () => void;
  onSaveToArchive: (game: GameRecord) => void;
}

type SubView = 'loading' | 'review' | 'manual' | 'summary';

export const AnalysisScreen: React.FC<AnalysisScreenProps> = ({
  game,
  showArrows,
  showCoachmark,
  analyzeOpponentMoves,
  autoSkipBestMoves,
  onDisableCoachmark,
  onBack,
  onSaveToArchive,
}) => {
  const [subView, setSubView] = useState<SubView>(game.analyzed ? 'review' : 'loading');
  const [progress, setProgress] = useState<number>(0);
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>(game.analyzed || []);
  const [accWhite, setAccWhite] = useState<number>(game.accuracyWhite);
  const [accBlack, setAccBlack] = useState<number>(game.accuracyBlack);
  const [idx, setIdx] = useState<number>(0);
  const [autoAdvanceEnabled, setAutoAdvanceEnabled] = useState<boolean>(true);

  // Interactive Retry mode
  const [retryMode, setRetryMode] = useState<boolean>(false);
  const [retryOrigin, setRetryOrigin] = useState<'error' | 'retry'>('retry');
  const [retryOutcome, setRetryOutcome] = useState<null | 'best' | 'good' | 'other'>(null);
  const [retryMessage, setRetryMessage] = useState<string | null>(null);
  const [retryFen, setRetryFen] = useState<string | null>(null);
  const [retryLastMove, setRetryLastMove] = useState<{ from: string; to: string } | null>(null);

  // Manual / Extended mode (Free move + MultiPV 3 lines + PGN export + First-Run Animated Modal)
  const [manualHistory, setManualHistory] = useState<string[]>([]);
  const [manualLastMove, setManualLastMove] = useState<{ from: string; to: string } | null>(null);
  const [manualLines, setManualLines] = useState<EngineLine[]>([]);
  const [manualEvalCp, setManualEvalCp] = useState<number>(0);
  const [manualDepth, setManualDepth] = useState<number>(12);
  const [manualEvaluating, setManualEvaluating] = useState<boolean>(false);
  const [showHandModal, setShowHandModal] = useState<boolean>(false);
  const [pgnCopied, setPgnCopied] = useState<boolean>(false);

  useEffect(() => {
    if (game.analyzed && game.analyzed.length > 0) {
      setAnalyzedMoves(game.analyzed);
      setSubView('review');
      return;
    }
    let cancelled = false;
    setSubView('loading');
    analyzeGameMoves(game.moves, (pct) => {
      if (!cancelled) setProgress(pct);
    }).then((res) => {
      if (cancelled) return;
      setAnalyzedMoves(res.moves);
      setAccWhite(res.accuracyWhite);
      setAccBlack(res.accuracyBlack);
      onSaveToArchive({
        ...game,
        accuracyWhite: res.accuracyWhite,
        accuracyBlack: res.accuracyBlack,
        analyzed: res.moves,
      });
      setIdx(0);
      setSubView('review');
    });
    return () => {
      cancelled = true;
    };
  }, [game]);

  const reviewMoves = useMemo(
    () => (analyzeOpponentMoves ? analyzedMoves : analyzedMoves.filter((m) => m.color === 'w')),
    [analyzedMoves, analyzeOpponentMoves]
  );
  const safeIdx = Math.min(idx, Math.max(0, reviewMoves.length - 1));
  const currentMove = reviewMoves[safeIdx] || null;
  const currentManualFen = manualHistory[manualHistory.length - 1] || currentMove?.fenAfter || new Chess().fen();

  // Chess.com-style auto-advance through best/good moves so user focuses on mistakes
  useEffect(() => {
    if (subView !== 'review' || !autoSkipBestMoves || !autoAdvanceEnabled || retryMode || !currentMove) return;
    if (safeIdx >= reviewMoves.length - 1) return;
    const isGoodOrBest =
      currentMove.quality === 'best' || currentMove.quality === 'good' || currentMove.quality === 'brilliant';
    if (!isGoodOrBest) return;
    const timer = setTimeout(() => {
      setIdx((i) => Math.min(reviewMoves.length - 1, i + 1));
    }, 750);
    return () => clearTimeout(timer);
  }, [subView, autoSkipBestMoves, autoAdvanceEnabled, retryMode, currentMove, safeIdx, reviewMoves.length]);

  useEffect(() => {
    if (subView !== 'manual') return;
    let cancelled = false;
    setManualEvaluating(true);
    stockfish.evaluate(currentManualFen, 12, 3).then((res) => {
      if (cancelled) return;
      setManualEvalCp(res.cp);
      setManualDepth(res.depth || 12);
      setManualLines(res.lines);
      setManualEvaluating(false);
    });
    return () => {
      cancelled = true;
    };
  }, [subView, currentManualFen]);

  const openManualMode = () => {
    const startFen = retryFen || currentMove?.fenAfter || new Chess().fen();
    setManualHistory([startFen]);
    setManualLastMove(null);
    setRetryMode(false);
    setRetryOutcome(null);
    setRetryMessage(null);
    setSubView('manual');
    if (showCoachmark) setShowHandModal(true);
  };

  const handleManualMove = (from: string, to: string, promotion = 'q'): boolean => {
    const c = new Chess(currentManualFen);
    try {
      const m = c.move({ from, to, promotion });
      if (!m) return false;
      setManualLastMove({ from: m.from, to: m.to });
      setManualHistory((h) => [...h, c.fen()]);
      return true;
    } catch {
      return false;
    }
  };

  const resetRetry = () => {
    setRetryMode(false);
    setRetryOutcome(null);
    setRetryMessage(null);
    setRetryFen(null);
    setRetryLastMove(null);
  };

  const handleStartRetry = (origin: 'error' | 'retry') => {
    if (!currentMove) return;
    setRetryOrigin(origin);
    setRetryMode(true);
    setRetryOutcome(null);
    setRetryFen(currentMove.fenBefore);
    setRetryLastMove(null);
    setRetryMessage(`Спробуй інший хід замість ${currentMove.san} — пересунь фігуру на дошці!`);
  };

  const handleRetryBoardMove = (from: string, to: string, promotion = 'q'): boolean => {
    if (!currentMove) return false;
    const baseFen = retryFen || currentMove.fenBefore;
    const c = new Chess(baseFen);
    try {
      const m = c.move({ from, to, promotion });
      if (!m) return false;
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
      const sanUk = toUkrainianSan(m.san);
      setRetryFen(c.fen());
      setRetryLastMove({ from: m.from, to: m.to });

      if (uci === currentMove.bestMoveBefore) {
        setRetryOutcome('best');
        setRetryMessage(`★ Чудово! ${sanUk} — найкращий хід у цій позиції!`);
      } else {
        setRetryOutcome('other');
        setRetryMessage(`Оцінюємо хід ${sanUk} через Stockfish...`);
        stockfish.evaluate(c.fen(), 10, 1).then((ev) => {
          const lossCp =
            currentMove.color === 'w'
              ? Math.max(0, currentMove.evalBefore - ev.cp)
              : Math.max(0, ev.cp - currentMove.evalBefore);
          if (lossCp <= 25) {
            setRetryOutcome('best');
            setRetryMessage(`★ Найкращий хід! ${sanUk} (${formatEval(ev.cp, ev.mate)}) — відмінне рішення.`);
          } else if (lossCp <= 80) {
            setRetryOutcome('good');
            setRetryMessage(`Добре! ${sanUk} (${formatEval(ev.cp, ev.mate)}) — надійне продовження. Найкращим було ${currentMove.bestMoveSan}.`);
          } else {
            setRetryOutcome('other');
            setRetryMessage(`Хід ${sanUk} → оцінка ${formatEval(ev.cp, ev.mate)}. Спробуй знайти ${currentMove.bestMoveSan}.`);
          }
        });
      }
      return true;
    } catch {
      return false;
    }
  };

  const counts = useMemo(() => {
    const c = { brilliant: 0, best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
    for (const m of analyzedMoves) c[m.quality]++;
    return c;
  }, [analyzedMoves]);

  // Base move classification (determines middle button color — stays RED for error even during retry!)
  const baseState: 'best' | 'retry' | 'error' = useMemo(() => {
    if (!currentMove) return 'best';
    if (currentMove.quality === 'blunder' || currentMove.quality === 'mistake') return 'error';
    if (currentMove.quality === 'inaccuracy') return 'retry';
    return 'best';
  }, [currentMove]);

  // Feedback card visual state: switches to GREEN ('best' / 'good') when user fixes the move!
  const cardVisualState: 'best' | 'retry' | 'error' = useMemo(() => {
    if (retryMode) {
      if (retryOutcome === 'best' || retryOutcome === 'good') return 'best';
      return retryOrigin === 'error' ? 'error' : 'retry';
    }
    return baseState;
  }, [retryMode, retryOutcome, retryOrigin, baseState]);

  const reviewArrows: BoardArrowSpec[] = useMemo(() => {
    if (!showArrows || !currentMove) return [];
    if (retryMode && !retryOutcome && currentMove.bestMoveBefore.length >= 4) {
      return [{ from: currentMove.bestMoveBefore.slice(0, 2), to: currentMove.bestMoveBefore.slice(2, 4), variant: 'retry' }];
    }
    if (!retryMode && baseState === 'error' && currentMove.opponentReply && currentMove.opponentReply.length >= 4) {
      return [{ from: currentMove.opponentReply.slice(0, 2), to: currentMove.opponentReply.slice(2, 4), variant: 'error' }];
    }
    if (!retryMode && currentMove.bestMoveBefore.length >= 4) {
      return [{ from: currentMove.bestMoveBefore.slice(0, 2), to: currentMove.bestMoveBefore.slice(2, 4), variant: 'best' }];
    }
    return [];
  }, [showArrows, currentMove, retryMode, retryOutcome, baseState]);

  const manualArrows: BoardArrowSpec[] = useMemo(() => {
    if (!showArrows || manualLines.length === 0) return [];
    const bm = manualLines[0].bestMove;
    if (bm && bm.length >= 4) {
      return [{ from: bm.slice(0, 2), to: bm.slice(2, 4), variant: 'best' }];
    }
    return [];
  }, [showArrows, manualLines]);

  const handleExportPgn = () => {
    const text = game.pgn || game.moves.join(' ');
    navigator.clipboard?.writeText(text).catch(() => {});
    setPgnCopied(true);
    setTimeout(() => setPgnCopied(false), 2500);
  };

  // ==================== LOADING VIEW ====================
  if (subView === 'loading') {
    return (
      <div className="screen-scroll" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
        <IconLoading size={44} color="#81B64C" />
        <h2 className="h2" style={{ marginTop: 12 }}>Аналізуємо партію...</h2>
        <p style={{ fontSize: 13, color: 'var(--color-text-secondary)', margin: 0 }}>
          Stockfish 19 (WASM) оцінює кожен хід локально на пристрої
        </p>
        <div
          style={{
            width: '100%',
            maxWidth: 260,
            height: 8,
            borderRadius: 99,
            background: 'var(--color-bg-surface)',
            overflow: 'hidden',
            marginTop: 6,
          }}
        >
          <div
            style={{
              width: `${Math.max(10, progress)}%`,
              height: '100%',
              background: 'var(--color-brand-accent)',
              transition: 'width 180ms ease',
            }}
          />
        </div>
        <span className="mono" style={{ fontSize: 13, color: 'var(--color-brand-accent)' }}>
          {progress}%
        </span>
      </div>
    );
  }

  // ==================== SUMMARY VIEW ====================
  if (subView === 'summary') {
    return (
      <div className="screen-scroll" style={{ paddingBottom: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h1 className="h1">Підсумок аналізу</h1>
          <button className="btn btn-ghost" style={{ minHeight: 36, padding: '6px 10px' }} onClick={() => setSubView('review')}>
            <IconBackArrow size={18} />
            <span>До ходів</span>
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <div className="card">
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Ви (Білі)</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-brand-accent)' }}>
              {accWhite}%
            </div>
          </div>
          <div className="card">
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>{game.opponent}</div>
            <div className="mono" style={{ fontSize: 24, fontWeight: 700, color: 'var(--color-text-secondary)' }}>
              {accBlack}%
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-best">★ Найкращий</span>
            <span className="mono" style={{ fontSize: 14 }}>{counts.best} ходів</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-good">
              <IconCheck size={15} color="#FFFFFF" /> Добре
            </span>
            <span className="mono" style={{ fontSize: 14 }}>{counts.good} ходів</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-inaccuracy">?! Неточність</span>
            <span className="mono" style={{ fontSize: 14 }}>{counts.inaccuracy} ходів</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-mistake">? Помилка</span>
            <span className="mono" style={{ fontSize: 14 }}>{counts.mistake} ходів</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="badge badge-blunder">?? Груба</span>
            <span className="mono" style={{ fontSize: 14 }}>{counts.blunder} ходів</span>
          </div>
        </div>

        <div className="toast-banner toast-success">
          <IconCheck size={18} color="#81B64C" />
          <span>Партію автоматично збережено в архів</span>
        </div>

        <button className="btn btn-primary btn-full" onClick={onBack}>
          Вийти в меню
        </button>
      </div>
    );
  }

  // ==================== MANUAL + MULTIPV VIEW ====================
  if (subView === 'manual') {
    const manualChess = new Chess(currentManualFen);
    const manualIsMate = manualChess.isCheckmate();
    const manualIsDraw = manualChess.isDraw() || manualChess.isStalemate();
    const manualMateWinner = manualIsMate ? (manualChess.turn() === 'b' ? 'білих (1–0)' : 'чорних (0–1)') : '';
    const whitePct = manualIsMate
      ? manualChess.turn() === 'b'
        ? 100
        : 0
      : evalToWhitePercent(manualEvalCp);
    return (
      <div className="screen-scroll" style={{ paddingBottom: 22, position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button
            className="btn btn-ghost"
            style={{ padding: '6px 8px', minHeight: 36 }}
            onClick={() => setSubView('review')}
          >
            <IconBackArrow size={20} />
            <span>Ручний аналіз</span>
          </button>
          <span className="mono" style={{ fontSize: 12, color: 'var(--color-semantic-info)' }}>
            Stockfish · d{manualDepth} {manualEvaluating ? '…' : ''}
          </span>
        </div>

        {/* Eval bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ flex: 1, height: 10, borderRadius: 5, background: '#161A16', overflow: 'hidden' }}>
            <div style={{ width: `${whitePct}%`, height: '100%', background: '#EEEED2', transition: 'width 240ms ease' }} />
          </div>
          <span className="mono" style={{ fontSize: 12, color: 'var(--color-brand-accent)', minWidth: 46, textAlign: 'right' }}>
            {formatEval(manualEvalCp)}
          </span>
        </div>

        {/* Centered Interactive Board */}
        <ChessBoard
          fen={currentManualFen}
          interactive={true}
          lastMove={manualLastMove}
          arrows={manualArrows}
          onMove={handleManualMove}
        />

        {/* Extended Mode: 3 Engine Lines (MultiPV) — Clickable Moves! */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 12px' }}>
          <div className="mono" style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>
            РОЗШИРЕНИЙ РЕЖИМ · НАТИСНІТЬ НА ХІД, ЩОБ ПЕРЕЙТИ
          </div>
          {manualIsMate ? (
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-brand-accent)', padding: '4px 0' }}>
              ♛ Мат! Перемога {manualMateWinner}
            </div>
          ) : manualIsDraw ? (
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-text-secondary)', padding: '4px 0' }}>
              ½–½ Пат / Нічия — доступних ходів немає
            </div>
          ) : manualLines.length === 0 ? (
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Розрахунок ліній...</div>
          ) : (
            manualLines.map((ln, i) => (
              <div key={ln.multipv} className="no-scrollbar" style={{ display: 'flex', gap: 8, alignItems: 'center', overflowX: 'auto' }}>
                <span
                  className="mono"
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    minWidth: 46,
                    flexShrink: 0,
                    color: i === 0 ? 'var(--color-brand-accent)' : 'var(--color-text-secondary)',
                  }}
                >
                  {formatEval(ln.cp, ln.mate)}
                </span>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'nowrap' }}>
                  {ln.pvSan.map((san, mvIdx) => {
                    const isWhiteMove = manualChess.turn() === 'w' ? mvIdx % 2 === 0 : mvIdx % 2 === 1;
                    return (
                      <button
                        key={`${ln.multipv}-${mvIdx}`}
                        className="mono"
                        onClick={() => {
                          const c = new Chess(currentManualFen);
                          let last: { from: string; to: string } | null = null;
                          for (let k = 0; k <= mvIdx; k++) {
                            const uci = ln.pvUci[k];
                            if (!uci || uci.length < 4) break;
                            try {
                              const m = c.move({
                                from: uci.slice(0, 2),
                                to: uci.slice(2, 4),
                                promotion: uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
                              });
                              if (m) last = { from: m.from, to: m.to };
                            } catch {
                              break;
                            }
                          }
                          if (last) {
                            setManualLastMove(last);
                            setManualHistory((h) => [...h, c.fen()]);
                          }
                        }}
                        style={{
                          fontSize: 12,
                          fontWeight: isWhiteMove ? 700 : 600,
                          padding: '3px 7px',
                          borderRadius: 5,
                          border: isWhiteMove ? '1px solid #D6D3CE' : '1px solid #45433E',
                          background: isWhiteMove ? '#F4F3F1' : '#1B1A18',
                          color: isWhiteMove ? '#1E1D1B' : '#F4F3F1',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {san}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        <div style={{ flex: 1 }} />

        {/* Bottom thumb-zone controls */}
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 10 }}>
          <button
            className="btn btn-secondary"
            disabled={manualHistory.length <= 1}
            onClick={() => setManualHistory((h) => (h.length > 1 ? h.slice(0, -1) : h))}
          >
            <IconArrowLeft size={20} />
            <span>Назад</span>
          </button>
          <button className="btn btn-secondary" onClick={handleExportPgn}>
            {pgnCopied ? (
              <>
                <IconCheck size={18} color="#81B64C" />
                <span>PGN скопійовано!</span>
              </>
            ) : (
              'Експортувати PGN'
            )}
          </button>
        </div>

        {/* First-Run Animated Hand Coachmark Modal */}
        {showHandModal && (
          <div className="modal-overlay" onClick={() => setShowHandModal(false)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ alignItems: 'center', textAlign: 'center' }}>
              <h3 className="h3">Вільний ручний аналіз</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: '18px' }}>
                Ви можете вільно пересувати <strong>свої фігури та фігури суперника</strong>, щоб перевірити власні варіанти — Stockfish миттєво перерахує оцінку.
              </p>

              {/* Animated 3x3 mini-board demo */}
              <div
                style={{
                  position: 'relative',
                  width: 186,
                  height: 186,
                  borderRadius: 10,
                  overflow: 'hidden',
                  border: '1.5px solid var(--color-border-default)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gridTemplateRows: 'repeat(3, 1fr)',
                }}
              >
                {Array.from({ length: 9 }).map((_, k) => {
                  const r = Math.floor(k / 3);
                  const c = k % 3;
                  const isLight = (r + c) % 2 === 0;
                  return (
                    <div
                      key={k}
                      style={{ background: isLight ? 'var(--color-board-light)' : 'var(--color-board-dark)' }}
                    />
                  );
                })}
                {/* White-outlined blue analysis arrow from bottom-left cell center (31,155) to top-right cell center (155,31) */}
                <svg viewBox="0 0 186 186" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                  <line x1="31" y1="155" x2="140" y2="46" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
                  <polygon points="155,31 131,40 146,55" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="3" strokeLinejoin="round" />
                  <line x1="31" y1="155" x2="140" y2="46" stroke="#38BDF8" strokeWidth="6" strokeLinecap="round" />
                  <polygon points="155,31 133,40 146,53" fill="#38BDF8" />
                </svg>
                {/* Animated Bishop centered in bottom-left square (cell 62x62 -> left: 7, top: 131) */}
                <div className="piece-demo-move" style={{ position: 'absolute', left: 7, top: 131 }}>
                  <ChessPieceSvg type="B" color="w" size={48} />
                </div>
                {/* Animated hand pointer */}
                <div className="hand-drag-demo" style={{ position: 'absolute', left: 20, top: 146 }}>
                  <IconHandPointer size={34} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%', marginTop: 4 }}>
                <button
                  className="btn btn-secondary"
                  style={{ fontSize: 12, padding: '10px 8px' }}
                  onClick={() => {
                    onDisableCoachmark();
                    setShowHandModal(false);
                  }}
                >
                  Більше не показувати
                </button>
                <button className="btn btn-primary" onClick={() => setShowHandModal(false)}>
                  Добре
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== STEP-BY-STEP REVIEW VIEW ====================
  const displayFen = retryMode && retryFen ? retryFen : currentMove?.fenAfter || new Chess().fen();
  const evalCp = currentMove ? currentMove.evalAfter : 0;
  const whitePct = evalToWhitePercent(evalCp);

  const cardBorder =
    cardVisualState === 'error'
      ? '#EF4444'
      : cardVisualState === 'retry'
        ? '#FFC800'
        : '#81B64C';
  const cardTitleCol =
    cardVisualState === 'error'
      ? '#F87171'
      : cardVisualState === 'retry'
        ? '#FFC800'
        : '#81B64C';

  const cardTitleText = (() => {
    if (retryMode) {
      if (retryOutcome === 'best') return '★ Найкращий хід!';
      if (retryOutcome === 'good') return 'Добре!';
      return retryOrigin === 'error' ? '?? Виправити помилку' : '?! Спробуй кращий хід';
    }
    return currentMove ? `${currentMove.moveNumber}. ${currentMove.titleUk}` : '';
  })();

  return (
    <div className="screen-scroll" style={{ paddingBottom: 22 }}>
      {/* Header: Always "Аналіз партії" + ManualAnalysisButton */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="btn btn-ghost" style={{ padding: '6px 8px', minHeight: 36 }} onClick={onBack}>
          <IconBackArrow size={20} />
          <span>Аналіз партії</span>
        </button>
        <button
          onClick={openManualMode}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 7,
            padding: '7px 11px',
            borderRadius: 8,
            background: 'var(--color-bg-surface)',
            border: '1.5px solid var(--color-brand-accent)',
            color: '#FFFFFF',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <IconManualAnalysis size={22} />
          <span>Ручний</span>
        </button>
      </div>

      {/* Eval bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, height: 10, borderRadius: 5, background: '#161A16', overflow: 'hidden' }}>
          <div style={{ width: `${whitePct}%`, height: '100%', background: '#EEEED2', transition: 'width 240ms ease' }} />
        </div>
        <span className="mono" style={{ fontSize: 12, color: cardTitleCol, minWidth: 48, textAlign: 'right' }}>
          {formatEval(evalCp)}
        </span>
      </div>

      {/* EvalFeedbackCard (updates to green "Найкращий хід" / "Добре" when fixed!) */}
      {currentMove && (
        <div
          className="card"
          style={{
            borderColor: cardBorder,
            borderWidth: 1.5,
            padding: '11px 13px',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            transition: 'border-color 200ms ease',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontFamily: 'var(--font-heading)', fontSize: 14, fontWeight: 700, color: cardTitleCol }}>
              {cardTitleText}
            </span>
            <span className="mono" style={{ fontSize: 12, color: cardTitleCol }}>
              {safeIdx + 1}/{reviewMoves.length}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', lineHeight: '17px' }}>
            {retryMode && retryMessage ? retryMessage : currentMove.explanationUk}
          </div>
        </div>
      )}

      {/* Centered Chessboard */}
      <ChessBoard
        fen={displayFen}
        interactive={retryMode}
        lastMove={
          retryMode
            ? retryLastMove
            : currentMove
              ? { from: currentMove.from, to: currentMove.to }
              : null
        }
        highlightColor={cardVisualState === 'error' ? 'error' : cardVisualState === 'retry' ? 'retry' : 'default'}
        arrows={reviewArrows}
        onMove={handleRetryBoardMove}
      />

      <div style={{ flex: 1 }} />

      {/* Bottom Thumb-Zone Navigation with exact Figma Chevron SVGs + persistent Red Error button */}
      <div style={{ display: 'grid', gridTemplateColumns: '48px 1fr 94px', gap: 8 }}>
        <button
          className="btn btn-secondary"
          style={{ padding: 0 }}
          disabled={safeIdx <= 0 && !retryMode}
          onClick={() => {
            resetRetry();
            setAutoAdvanceEnabled(false);
            setIdx((i) => Math.max(0, i - 1));
          }}
          aria-label="Попередній хід"
        >
          <IconArrowLeft size={22} />
        </button>

        {baseState === 'error' && (
          <button
            className="btn btn-error"
            style={{ fontSize: 12, padding: '10px 8px' }}
            onClick={() => (retryMode ? resetRetry() : handleStartRetry('error'))}
          >
            {retryMode ? (
              <>
                <IconRetry size={16} color="#FFFFFF" />
                <span>Повернути</span>
              </>
            ) : (
              '?? Виправити помилку'
            )}
          </button>
        )}

        {baseState === 'retry' && (
          <button
            className="btn btn-retry"
            style={{ fontSize: 12, padding: '10px 8px' }}
            onClick={() => (retryMode ? resetRetry() : handleStartRetry('retry'))}
          >
            <IconRetry size={16} color="#161A16" />
            <span>{retryMode ? 'Повернути' : 'Виправити хід'}</span>
          </button>
        )}

        {baseState === 'best' && (
          <button
            className="btn btn-primary"
            style={{ fontSize: 12, padding: '10px 8px' }}
            onClick={openManualMode}
          >
            ★ Найкращий хід
          </button>
        )}

        <button
          className="btn btn-primary"
          style={{ fontSize: 13, padding: '10px 8px', gap: 4 }}
          onClick={() => {
            resetRetry();
            setAutoAdvanceEnabled(true);
            if (safeIdx >= reviewMoves.length - 1) {
              setSubView('summary');
            } else {
              setIdx((i) => Math.min(reviewMoves.length - 1, i + 1));
            }
          }}
        >
          <span>{safeIdx >= reviewMoves.length - 1 ? 'Підсумок' : 'Далі'}</span>
          {safeIdx < reviewMoves.length - 1 && <IconArrowRight size={18} color="#FFFFFF" />}
        </button>
      </div>
    </div>
  );
};
