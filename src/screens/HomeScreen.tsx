import React, { useState } from 'react';
import type { GameRecord } from '../engine/stockfishService';
import { AppIconLogo, IconBlitz, IconBullet, IconRapid } from '../components/Icons';

interface HomeScreenProps {
  username: string;
  userRating: number;
  unrated: boolean;
  onToggleUnrated: () => void;
  selectedMode: 'bullet' | 'blitz' | 'rapid';
  onSelectMode: (m: 'bullet' | 'blitz' | 'rapid') => void;
  opponentType: 'local' | 'bot';
  onSelectOpponentType: (t: 'local' | 'bot') => void;
  onStartGame: (overrideOpponent?: 'local' | 'bot') => void;
  onShowOnlineUnavailable: () => void;
  lastGame?: GameRecord;
  onOpenLastGame: (game: GameRecord) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  username,
  userRating,
  unrated,
  onToggleUnrated,
  selectedMode,
  onSelectMode,
  opponentType,
  onSelectOpponentType,
  onStartGame,
  onShowOnlineUnavailable,
  lastGame,
  onOpenLastGame,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);

  const modes: Array<{ id: 'bullet' | 'blitz' | 'rapid'; label: string; icon: React.ReactNode }> = [
    { id: 'bullet', label: '1+0', icon: <IconBullet size={24} /> },
    { id: 'blitz', label: '3+2', icon: <IconBlitz size={24} /> },
    { id: 'rapid', label: '10+0', icon: <IconRapid size={24} /> },
  ];

  return (
    <div className="screen-scroll" style={{ position: 'relative' }}>
      {/* Header with App Icon Logo + User Rating Badge */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <AppIconLogo size={36} />
          <h1 className="h1" style={{ fontSize: 19, whiteSpace: 'nowrap' }}>Chess.com Prototype</h1>
        </div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '4px 9px',
            borderRadius: 999,
            background: 'var(--color-bg-surface)',
            border: '1px solid var(--color-border-default)',
            flexShrink: 0,
          }}
          title="Ваш поточний рейтинг"
        >
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-text-secondary)', maxWidth: 64, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {username}
          </span>
          <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-brand-accent)' }}>
            {userRating}
          </span>
        </div>
      </div>

      {/* Toggle: Unrated mode */}
      <div className="toggle-row" onClick={onToggleUnrated} role="switch" aria-checked={unrated}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>
            {unrated ? 'Без рейтингу' : 'Рейтингова партія'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            {unrated ? 'Грайте без ризику втрати рейтингу' : 'Результат впливає на рейтинг профілю'}
          </div>
        </div>
        <div className={`toggle-track ${unrated ? 'on' : ''}`}>
          <div className="toggle-thumb" />
        </div>
      </div>

      {/* Time Controls & Opponent Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
          Контроль часу та режим
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {modes.map((m) => {
            const active = selectedMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => onSelectMode(m.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  padding: '10px 8px',
                  borderRadius: 8,
                  background: active ? 'var(--color-bg-elevated)' : 'var(--color-bg-primary)',
                  border: active ? '1.5px solid var(--color-brand-accent)' : '1px solid var(--color-border-default)',
                  color: 'var(--color-text-primary)',
                  cursor: 'pointer',
                  transition: 'all 150ms ease',
                }}
              >
                {m.icon}
                <span className="mono" style={{ fontSize: 13, fontWeight: 600 }}>
                  {m.label}
                </span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setPickerOpen(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 12px',
            borderRadius: 8,
            background: 'var(--color-bg-primary)',
            border: '1px solid var(--color-border-default)',
            color: 'var(--color-text-secondary)',
            cursor: 'pointer',
            fontSize: 13,
            fontWeight: 500,
          }}
        >
          <span>{opponentType === 'bot' ? 'Гра проти бота (Stockfish)' : 'Локальна гра сам із собою'}</span>
          <span style={{ color: 'var(--color-brand-accent)', fontWeight: 700 }}>Змінити →</span>
        </button>
      </div>

      <button className="btn btn-primary btn-full" onClick={() => onStartGame()}>
        {opponentType === 'bot'
          ? 'Грати проти бота Stockfish'
          : unrated
            ? 'Грати без рейтингу'
            : 'Розпочати партію'}
      </button>

      {/* Recent Game */}
      {lastGame && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)' }}>Остання партія</div>
          <div
            className="card"
            onClick={() => onOpenLastGame(lastGame)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              cursor: 'pointer',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {lastGame.opponent} ({lastGame.opponentRating})
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                {lastGame.timeControl} · {lastGame.timestamp} · Точність {lastGame.accuracyWhite}%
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
                  lastGame.result === 'win'
                    ? 'var(--color-brand-primary)'
                    : lastGame.result === 'loss'
                      ? 'var(--color-semantic-error-bg)'
                      : 'var(--color-bg-elevated)',
                color: '#FFFFFF',
                flexShrink: 0,
              }}
            >
              {lastGame.result === 'win'
                ? `+${lastGame.ratingDelta || 8}`
                : lastGame.result === 'loss'
                  ? `-${Math.abs(lastGame.ratingDelta || 6)}`
                  : '½'}
            </span>
          </div>
        </div>
      )}

      {/* Opponent Picker Modal (Local / Stockfish Bot / Online Unavailable) */}
      {pickerOpen && (
        <div className="modal-overlay" onClick={() => setPickerOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <h3 className="h3">Вибір суперника</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                className="btn btn-secondary btn-full"
                style={{
                  justifyContent: 'space-between',
                  borderColor: opponentType === 'local' ? 'var(--color-brand-accent)' : undefined,
                }}
                onClick={() => {
                  onSelectOpponentType('local');
                  setPickerOpen(false);
                }}
              >
                <span>Локальна гра сам із собою</span>
                <span style={{ fontSize: 11, color: 'var(--color-brand-accent)' }}>2 гравці</span>
              </button>

              <button
                className="btn btn-secondary btn-full"
                style={{
                  justifyContent: 'space-between',
                  borderColor: opponentType === 'bot' ? 'var(--color-brand-accent)' : undefined,
                }}
                onClick={() => {
                  onSelectOpponentType('bot');
                  setPickerOpen(false);
                  onStartGame('bot');
                }}
              >
                <span>Грати проти бота (Stockfish)</span>
                <span style={{ fontSize: 11, color: 'var(--color-semantic-info)' }}>AI ~1200</span>
              </button>

              <button
                className="btn btn-secondary btn-full"
                style={{ justifyContent: 'space-between', opacity: 0.85 }}
                onClick={() => {
                  setPickerOpen(false);
                  onShowOnlineUnavailable();
                }}
              >
                <span>Онлайн суперник</span>
                <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>Пошук матчу</span>
              </button>
            </div>
            <button className="btn btn-ghost btn-full" onClick={() => setPickerOpen(false)}>
              Закрити
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
