import React, { useState } from 'react';

interface SettingsScreenProps {
  currentUser: string;
  userRating: number;
  accounts: string[];
  onSwitchAccount: (name: string) => void;
  onCreateAccount: (name: string) => void;
  onLogout: () => void;
  remainingAnalyses: number;
  maxAnalyses: number;
  onResetAnalyses: () => void;
  onExhaustAnalyses: () => void;
  analyzeOpponentMoves: boolean;
  onToggleAnalyzeOpponent: () => void;
  autoSkipBestMoves: boolean;
  onToggleAutoSkipBest: () => void;
  showArrows: boolean;
  onToggleArrows: () => void;
  showCoachmark: boolean;
  onToggleCoachmark: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  simulateOffline: boolean;
  onToggleOffline: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  currentUser,
  userRating,
  accounts,
  onSwitchAccount,
  onCreateAccount,
  onLogout,
  remainingAnalyses,
  maxAnalyses,
  onResetAnalyses,
  onExhaustAnalyses,
  analyzeOpponentMoves,
  onToggleAnalyzeOpponent,
  autoSkipBestMoves,
  onToggleAutoSkipBest,
  showArrows,
  onToggleArrows,
  showCoachmark,
  onToggleCoachmark,
  soundEnabled,
  onToggleSound,
  simulateOffline,
  onToggleOffline,
}) => {
  const [authOpen, setAuthOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [authError, setAuthError] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (trimmed.length < 2) {
      setAuthError('Введіть ім’я акаунту (мінімум 2 символи)');
      return;
    }
    onCreateAccount(trimmed);
    setNewName('');
    setAuthError('');
    setAuthOpen(false);
  };

  return (
    <div className="screen-scroll">
      <h1 className="h1">Налаштування</h1>

      {/* Account Authorization Card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Поточний акаунт</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: '#FFFFFF' }}>{currentUser}</span>
              <span className="mono" style={{ fontSize: 12, fontWeight: 700, color: 'var(--color-brand-accent)' }}>
                {userRating}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn btn-secondary"
              style={{ minHeight: 34, padding: '6px 10px', fontSize: 12 }}
              onClick={() => setAuthOpen((o) => !o)}
            >
              {authOpen ? 'Закрити' : 'Акаунти'}
            </button>
            <button
              className="btn btn-ghost"
              style={{ minHeight: 34, padding: '6px 10px', fontSize: 12, color: 'var(--color-semantic-error)' }}
              onClick={onLogout}
            >
              Вийти
            </button>
          </div>
        </div>

        {authOpen && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6, borderTop: '1px solid var(--color-border-default)' }}>
            {accounts.length > 1 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {accounts.map((acc) => (
                  <button
                    key={acc}
                    className={`chip ${acc === currentUser ? 'active' : ''}`}
                    onClick={() => {
                      onSwitchAccount(acc);
                      setAuthOpen(false);
                    }}
                  >
                    {acc}
                  </button>
                ))}
              </div>
            )}
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input
                className="input-field"
                placeholder="Нове ім’я акаунту (напр. Maksym_21)"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setAuthError('');
                }}
              />
              {authError && <span style={{ fontSize: 11, color: 'var(--color-semantic-error)' }}>{authError}</span>}
              <button type="submit" className="btn btn-primary btn-full" style={{ minHeight: 38, fontSize: 13 }}>
                Створити та увійти в новий акаунт
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Language card (no checkmark per user feedback) */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Мова інтерфейсу і тренера</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Повна українська локалізація</div>
        </div>
        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-brand-accent)' }}>Українська</span>
      </div>

      {/* Daily limit card */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>
          Денний ліміт аналізів:{' '}
          <span className="mono" style={{ color: remainingAnalyses > 0 ? 'var(--color-brand-accent)' : 'var(--color-semantic-error)' }}>
            {remainingAnalyses} / {maxAnalyses}
          </span>
        </div>
        <div style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          Перед витратою завжди показується вікно підтвердження (Limit Guard).
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button className="btn btn-secondary" onClick={onResetAnalyses}>
            Відновити (3/3)
          </button>
          <button className="btn btn-secondary" onClick={onExhaustAnalyses}>
            Тест: ліміт 0/3
          </button>
        </div>
      </div>

      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)', marginTop: 4 }}>
        Відображення аналізу
      </div>

      <div className="toggle-row" onClick={onToggleAnalyzeOpponent}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Аналізувати ходи суперника</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            Вимкнено за замовчуванням — фокус на ваших ходах
          </div>
        </div>
        <div className={`toggle-track ${analyzeOpponentMoves ? 'on' : ''}`}>
          <div className="toggle-thumb" />
        </div>
      </div>

      <div className="toggle-row" onClick={onToggleAutoSkipBest}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Промотка найкращих ходів</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            Автоматично переходити до неточностей та помилок
          </div>
        </div>
        <div className={`toggle-track ${autoSkipBestMoves ? 'on' : ''}`}>
          <div className="toggle-thumb" />
        </div>
      </div>

      <div className="toggle-row" onClick={onToggleArrows}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>Стрілки оцінок на дошці</span>
        <div className={`toggle-track ${showArrows ? 'on' : ''}`}>
          <div className="toggle-thumb" />
        </div>
      </div>

      <div className="toggle-row" onClick={onToggleCoachmark}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>Підказка ручного аналізу</span>
        <div className={`toggle-track ${showCoachmark ? 'on' : ''}`}>
          <div className="toggle-thumb" />
        </div>
      </div>

      <div className="toggle-row" onClick={onToggleSound}>
        <span style={{ fontSize: 14, fontWeight: 500 }}>Звукові ефекти ходів</span>
        <div className={`toggle-track ${soundEnabled ? 'on' : ''}`}>
          <div className="toggle-thumb" />
        </div>
      </div>

      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-text-muted)', marginTop: 4 }}>
        Демонстрація помилкових станів (для захисту)
      </div>

      <div className="toggle-row" onClick={onToggleOffline}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500 }}>Симулювати Offline-режим</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Показує помилку мережі при збереженні / вході</div>
        </div>
        <div className={`toggle-track ${simulateOffline ? 'on' : ''}`}>
          <div className="toggle-thumb" />
        </div>
      </div>
    </div>
  );
};
