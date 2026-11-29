import { Chess } from 'chess.js';

export type MoveQuality = 'brilliant' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface EngineLine {
  multipv: number;
  cp: number; // centipawns from White perspective
  mate?: number;
  pvUci: string[];
  pvSan: string[];
  bestMove: string;
}

export interface EvalResult {
  cp: number; // from White perspective
  mate?: number;
  depth: number;
  bestMove: string;
  lines: EngineLine[];
}

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: number;
  evalAfter: number;
  bestMoveBefore: string;
  bestMoveSan: string;
  opponentReply?: string;
  quality: MoveQuality;
  titleUk: string;
  explanationUk: string;
}

export interface GameRecord {
  id: string;
  opponent: string;
  opponentRating: number;
  mode: 'bullet' | 'blitz' | 'rapid' | 'local';
  timeControl: string;
  rated: boolean;
  result: 'win' | 'loss' | 'draw';
  ratingDelta: number;
  timestamp: string;
  createdAt: number;
  accuracyWhite: number;
  accuracyBlack: number;
  pgn: string;
  moves: string[]; // SAN moves
  analyzed?: AnalyzedMove[];
}

const PIECE_UK: Record<string, string> = {
  K: 'Кр',
  Q: 'Ф',
  R: 'Т',
  B: 'С',
  N: 'К',
};

export function toUkrainianSan(san: string): string {
  if (!san) return '';
  if (san === 'O-O') return '0-0';
  if (san === 'O-O-O') return '0-0-0';
  const first = san[0];
  if (PIECE_UK[first]) {
    return PIECE_UK[first] + san.slice(1);
  }
  return san;
}

export function formatEval(cp: number, mate?: number): string {
  if (mate !== undefined) {
    return mate > 0 ? `+M${mate}` : `-M${Math.abs(mate)}`;
  }
  const pawns = cp / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(2)}`;
}

export function evalToWhitePercent(cp: number, mate?: number): number {
  if (mate !== undefined) return mate > 0 ? 96 : 4;
  const clamped = Math.max(-800, Math.min(800, cp));
  return Math.round(50 + (clamped / 800) * 46);
}

function uciListToSan(fen: string, uciMoves: string[], maxMoves = 5): string[] {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const uci of uciMoves.slice(0, maxMoves)) {
    if (uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
      });
      if (!m) break;
      out.push(toUkrainianSan(m.san));
    } catch {
      break;
    }
  }
  return out;
}

// Fast heuristic fallback if Stockfish WASM worker isn't ready yet
function heuristicEval(fen: string): EvalResult {
  const chess = new Chess(fen);
  const weights: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  let score = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      score += (cell.color === 'w' ? 1 : -1) * (weights[cell.type] || 0);
    }
  }
  const legal = chess.moves({ verbose: true });
  const best = legal[0];
  const bestUci = best ? `${best.from}${best.to}${best.promotion ?? ''}` : '';
  return {
    cp: score,
    depth: 1,
    bestMove: bestUci,
    lines: best
      ? [{ multipv: 1, cp: score, pvUci: [bestUci], pvSan: [toUkrainianSan(best.san)], bestMove: bestUci }]
      : [],
  };
}

class StockfishEngine {
  private worker: Worker | null = null;
  private ready = false;
  private initPromise: Promise<void> | null = null;
  private queue: Array<() => Promise<void>> = [];
  private busy = false;

  private ensureInit(): Promise<void> {
    if (this.ready && this.worker) return Promise.resolve();
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<void>((resolve) => {
      try {
        const w = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = w;
        const timeout = setTimeout(() => {
          this.ready = false;
          resolve();
        }, 5000);

        const onInitMsg = (e: MessageEvent) => {
          const line = typeof e.data === 'string' ? e.data : '';
          if (line.includes('uciok')) {
            w.postMessage('isready');
          } else if (line.includes('readyok')) {
            clearTimeout(timeout);
            w.removeEventListener('message', onInitMsg);
            this.ready = true;
            resolve();
          }
        };
        w.addEventListener('message', onInitMsg);
        w.onerror = () => {
          clearTimeout(timeout);
          this.ready = false;
          resolve();
        };
        w.postMessage('uci');
      } catch {
        this.ready = false;
        resolve();
      }
    });
    return this.initPromise;
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push(async () => {
        try {
          resolve(await task());
        } catch (err) {
          reject(err);
        }
      });
      this.drain();
    });
  }

  private async drain() {
    if (this.busy) return;
    this.busy = true;
    while (this.queue.length > 0) {
      const next = this.queue.shift()!;
      await next();
    }
    this.busy = false;
  }

  public evaluate(fen: string, depth = 11, multiPv = 1): Promise<EvalResult> {
    return this.enqueue(async () => {
      await this.ensureInit();
      if (!this.ready || !this.worker) {
        return heuristicEval(fen);
      }
      const chess = new Chess(fen);
      if (chess.isGameOver()) {
        const mateScore = chess.isCheckmate() ? (chess.turn() === 'w' ? -10000 : 10000) : 0;
        return { cp: mateScore, depth: 0, bestMove: '', lines: [] };
      }

      const turnSign = chess.turn() === 'w' ? 1 : -1;
      const w = this.worker;

      return new Promise<EvalResult>((resolve) => {
        const lineMap = new Map<number, EngineLine>();
        let finalDepth = 1;
        let resolved = false;

        const finish = (bestMove: string) => {
          if (resolved) return;
          resolved = true;
          clearTimeout(timer);
          w.removeEventListener('message', onMsg);
          const lines = [...lineMap.values()].sort((a, b) => a.multipv - b.multipv);
          const top = lines[0];
          resolve({
            cp: top ? top.cp : 0,
            mate: top?.mate,
            depth: finalDepth,
            bestMove: bestMove || top?.bestMove || '',
            lines,
          });
        };

        const timer = setTimeout(() => {
          w.postMessage('stop');
          finish('');
        }, 4500);

        const onMsg = (e: MessageEvent) => {
          const msg = typeof e.data === 'string' ? e.data : '';
          if (msg.startsWith('info ') && msg.includes(' pv ')) {
            const depthM = msg.match(/\bdepth (\d+)/);
            const mpvM = msg.match(/\bmultipv (\d+)/);
            const cpM = msg.match(/\bscore cp (-?\d+)/);
            const mateM = msg.match(/\bscore mate (-?\d+)/);
            const pvM = msg.match(/\bpv (.+)$/);
            if (pvM) {
              const mpv = mpvM ? parseInt(mpvM[1], 10) : 1;
              if (depthM) finalDepth = Math.max(finalDepth, parseInt(depthM[1], 10));
              const pvUci = pvM[1].trim().split(/\s+/);
              const cp = cpM
                ? parseInt(cpM[1], 10) * turnSign
                : mateM
                  ? (parseInt(mateM[1], 10) > 0 ? 9900 : -9900) * turnSign
                  : 0;
              const mate = mateM ? parseInt(mateM[1], 10) * turnSign : undefined;
              lineMap.set(mpv, {
                multipv: mpv,
                cp,
                mate,
                pvUci,
                pvSan: uciListToSan(fen, pvUci, 4),
                bestMove: pvUci[0] || '',
              });
            }
          } else if (msg.startsWith('bestmove ')) {
            const bm = msg.split(/\s+/)[1] || '';
            finish(bm === '(none)' ? '' : bm);
          }
        };

        w.addEventListener('message', onMsg);
        w.postMessage(`setoption name MultiPV value ${multiPv}`);
        w.postMessage(`position fen ${fen}`);
        w.postMessage(`go depth ${depth}`);
      });
    });
  }
}

export const stockfish = new StockfishEngine();

export function classifyMove(
  lossCp: number,
  playedUci: string,
  bestUci: string,
  sanUk: string,
  bestSanUk: string
): { quality: MoveQuality; titleUk: string; explanationUk: string } {
  if (playedUci === bestUci || lossCp <= 25) {
    return {
      quality: 'best',
      titleUk: `★ Найкращий хід: ${sanUk}`,
      explanationUk: 'Точне рішення — ви зберегли максимум ініціативи та контролю над ключовими полями.',
    };
  }
  if (lossCp <= 75) {
    return {
      quality: 'good',
      titleUk: `Добре: ${sanUk}`,
      explanationUk: `Солідний хід. Трохи точнішим варіантом рушій вважав ${bestSanUk}.`,
    };
  }
  if (lossCp <= 150) {
    return {
      quality: 'inaccuracy',
      titleUk: `?! Неточність: ${sanUk}`,
      explanationUk: `Можна було зіграти активніше — спробуй повернути хід і перевірити ${bestSanUk}.`,
    };
  }
  if (lossCp <= 280) {
    return {
      quality: 'mistake',
      titleUk: `? Помилка: ${sanUk}`,
      explanationUk: `Цей хід віддає частину переваги. Кращим продовженням було ${bestSanUk}.`,
    };
  }
  return {
    quality: 'blunder',
    titleUk: `?? Груба помилка: ${sanUk}`,
    explanationUk: `Суперник отримує сильну тактичну відповідь (червона стрілка). Краще було зіграти ${bestSanUk}.`,
  };
}

export async function analyzeGameMoves(
  sanMoves: string[],
  onProgress?: (pct: number) => void
): Promise<{ moves: AnalyzedMove[]; accuracyWhite: number; accuracyBlack: number }> {
  const chess = new Chess();
  const analyzed: AnalyzedMove[] = [];
  const wLosses: number[] = [];
  const bLosses: number[] = [];

  let prevEval = await stockfish.evaluate(chess.fen(), 9, 1);

  for (let i = 0; i < sanMoves.length; i++) {
    const fenBefore = chess.fen();
    const m = chess.move(sanMoves[i]);
    if (!m) break;
    const fenAfter = chess.fen();
    const nextEval = await stockfish.evaluate(fenAfter, 9, 1);

    const playedUci = `${m.from}${m.to}${m.promotion ?? ''}`;
    const bestUci = prevEval.bestMove || playedUci;
    const bestSanUk = bestUci ? uciListToSan(fenBefore, [bestUci], 1)[0] || toUkrainianSan(m.san) : toUkrainianSan(m.san);
    const sanUk = toUkrainianSan(m.san);

    const lossCp =
      m.color === 'w'
        ? Math.max(0, prevEval.cp - nextEval.cp)
        : Math.max(0, nextEval.cp - prevEval.cp);

    if (m.color === 'w') wLosses.push(lossCp);
    else bLosses.push(lossCp);

    const cls = classifyMove(lossCp, playedUci, bestUci, sanUk, bestSanUk);

    analyzed.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: m.color,
      san: sanUk,
      uci: playedUci,
      from: m.from,
      to: m.to,
      fenBefore,
      fenAfter,
      evalBefore: prevEval.cp,
      evalAfter: nextEval.cp,
      bestMoveBefore: bestUci,
      bestMoveSan: bestSanUk,
      opponentReply: nextEval.bestMove,
      ...cls,
    });

    prevEval = nextEval;
    onProgress?.(Math.round(((i + 1) / sanMoves.length) * 100));
  }

  const calcAcc = (losses: number[]) => {
    if (!losses.length) return 100;
    const avg = losses.reduce((a, b) => a + b, 0) / losses.length;
    return Math.max(35, Math.min(99.5, Number((100 - avg * 0.22).toFixed(1))));
  };

  return {
    moves: analyzed,
    accuracyWhite: calcAcc(wLosses),
    accuracyBlack: calcAcc(bLosses),
  };
}
