import React, { useMemo, useState } from 'react';
import type { GameRecord } from '../engine/stockfishService';
import { IconFilter, IconSort } from '../components/Icons';

interface ArchiveScreenProps {
  games: GameRecord[];
  isOffline: boolean;
  onSelectGame: (game: GameRecord) => void;
  onRetryOnline: () => void;
}

type FilterType = 'all' | 'rated' | 'loss' | 'unrated';
type SortBy = 'date' | 'rating' | 'time';

const TIME_ORDER: Record<string, number> = {
  '1+0': 1,
  '3+2': 2,
  '10+0': 3,
};

export const ArchiveScreen: React.FC<ArchiveScreenProps> = ({
  games,
  isOffline,
  onSelectGame,
  onRetryOnline,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterType>('all');
  const [sortBy, setSortBy] = useState<SortBy>('date');
  const [sortDesc, setSortDesc] = useState(true);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games
      .filter((g) => {
        if (q && !g.opponent.toLowerCase().includes(q) && !g.timeControl.toLowerCase().includes(q)) return false;
        if (filter === 'rated') return g.rated;
        if (filter === 'unrated') return !g.rated;
        if (filter === 'loss') return g.result === 'loss';
        return true;
      })
      .sort((a, b) => {
        let diff = 0;
        if (sortBy === 'date') diff = a.createdAt - b.createdAt;
        else if (sortBy === 'rating') diff = a.opponentRating - b.opponentRating;
        else if (sortBy === 'time') diff = (TIME_ORDER[a.timeControl] || 0) - (TIME_ORDER[b.timeControl] || 0);
        return sortDesc ? -diff : diff;
      });
  }, [games, query, filter, sortBy, sortDesc]);

  const sortLabels: Record<SortBy, string> = {
    date: 'Дата',
    rating: 'Рейтинг',
    time: 'Режим',
  };

  return (
    <div className="screen-scroll" style={{ position: 'relative' }}>
      <h1 className="h1" style={{ flexShrink: 0 }}>Архів партій</h1>

      {isOffline && (
        <div className="toast-banner toast-error" style={{ flexShrink: 0 }}>
          <span>Помилка: відсутнє з’єднання з мережею (Offline). Показано локальний кеш.</span>
        </div>
      )}

      {/* Search Input */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flexShrink: 0 }}>
        <label style={{ fontSize: 12, color: 'var(--color-text-secondary)', fontWeight: 500 }}>
          Пошук в архіві
        </label>
        <input
          className="input-field"
          placeholder="Пошук партії за суперником..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {/* Filter (opens sort-by panel) + Sort Direction + Chips */}
      <div
        className="no-scrollbar"
        style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', paddingBottom: 2, flexShrink: 0 }}
      >
        <button
          className="chip"
          style={{
            padding: '6px 9px',
            borderColor: sortMenuOpen || sortBy !== 'date' ? 'var(--color-brand-accent)' : undefined,
          }}
          onClick={() => setSortMenuOpen((v) => !v)}
          title="Сортування за критерієм"
        >
          <IconFilter size={16} color={sortMenuOpen || sortBy !== 'date' ? '#81B64C' : '#D1CFCB'} />
        </button>
        <button
          className="chip"
          style={{ padding: '6px 9px' }}
          onClick={() => setSortDesc((s) => !s)}
          title={sortDesc ? 'За спаданням' : 'За зростанням'}
        >
          <span style={{ display: 'inline-flex', transform: sortDesc ? 'none' : 'scaleY(-1)', transition: 'transform 150ms' }}>
            <IconSort size={16} />
          </span>
        </button>
        {(
          [
            { id: 'all', label: `Усі (${games.length})` },
            { id: 'rated', label: 'Рейтингові' },
            { id: 'loss', label: 'Поразки' },
          ] as const
        ).map((ch) => (
          <button
            key={ch.id}
            className={`chip ${filter === ch.id ? 'active' : ''}`}
            onClick={() => setFilter(ch.id)}
          >
            {ch.label}
          </button>
        ))}
      </div>

      {/* SortFilterPanel (1-to-1 with Figma SortFilterPanel component) */}
      {sortMenuOpen && (
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 10px',
            borderRadius: 10,
            background: '#2C2A27',
            border: '1px solid #45433E',
            animation: 'fadeSlideIn 160ms ease',
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 500, color: '#A8A29E', whiteSpace: 'nowrap' }}>
            Сортувати:
          </span>
          {(['date', 'rating', 'time'] as const).map((key) => {
            const active = sortBy === key;
            return (
              <button
                key={key}
                onClick={() => {
                  setSortBy(key);
                  setSortMenuOpen(false);
                }}
                style={{
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  padding: '4px 10px',
                  borderRadius: 999,
                  border: active ? '1px solid transparent' : '1px solid #45433E',
                  background: active ? '#448601' : '#1E1D1B',
                  color: active ? '#FFFFFF' : '#D9D6D1',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {sortLabels[key]}
              </button>
            );
          })}
        </div>
      )}

      {/* Game List or Empty State */}
      {filtered.length === 0 ? (
        <div
          className="card"
          style={{
            textAlign: 'center',
            padding: '28px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            alignItems: 'center',
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 700 }}>Партій не знайдено</div>
          <div style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>
            Спробуйте змінити фільтр або пошуковий запит.
          </div>
          <button
            className="btn btn-secondary"
            style={{ marginTop: 4 }}
            onClick={() => {
              setQuery('');
              setFilter('all');
            }}
          >
            Скинути фільтри
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((g) => (
            <div
              key={g.id}
              className="card"
              onClick={() => onSelectGame(g)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                cursor: 'pointer',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>
                  {g.opponent} ({g.opponentRating})
                </div>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                  {g.timeControl} · {g.timestamp} · Точність {g.accuracyWhite}%
                </div>
              </div>
              <span
                className="mono"
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  padding: '4px 8px',
                  borderRadius: 6,
                  background:
                    g.result === 'win'
                      ? 'var(--color-brand-primary)'
                      : g.result === 'loss'
                        ? 'var(--color-semantic-error-bg)'
                        : 'var(--color-bg-elevated)',
                  color: '#FFFFFF',
                  flexShrink: 0,
                }}
              >
                {g.result === 'win'
                  ? `+${g.ratingDelta || 8}`
                  : g.result === 'loss'
                    ? `-${Math.abs(g.ratingDelta || 6)}`
                    : '½'}
              </span>
            </div>
          ))}
        </div>
      )}

      {isOffline && (
        <button className="btn btn-secondary btn-full" onClick={onRetryOnline}>
          Перевірити з’єднання
        </button>
      )}
    </div>
  );
};
