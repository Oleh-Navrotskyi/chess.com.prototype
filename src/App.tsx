import { useEffect, useState } from 'react';
import { INITIAL_ARCHIVE } from './data/mockArchive';
import type { GameRecord } from './engine/stockfishService';
import { AppIconLogo, IconArchive, IconMenu, IconPawn } from './components/Icons';
import { HomeScreen } from './screens/HomeScreen';
import { LocalGameScreen } from './screens/LocalGameScreen';
import { AnalysisScreen } from './screens/AnalysisScreen';
import { ArchiveScreen } from './screens/ArchiveScreen';
import { SettingsScreen } from './screens/SettingsScreen';

type Screen = 'home' | 'localGame' | 'result' | 'analysis' | 'archive' | 'settings';
type ModalKind = null | 'confirmLimit' | 'limitReached' | 'offline' | 'onlineUnavailable';

interface AccountData {
  rating: number;
  archive: GameRecord[];
  remainingAnalyses: number;
  analyzeOpponentMoves: boolean;
  autoSkipBestMoves: boolean;
  showArrows: boolean;
  showCoachmark: boolean;
  soundEnabled: boolean;
}

interface StoredState {
  currentUser: string | null;
  accounts: Record<string, AccountData>;
}

const MAX_ANALYSES = 3;
const STORAGE_KEY = 'chess_proto_accounts_v1';

function createDefaultAccount(withSamples: boolean): AccountData {
  return {
    rating: withSamples ? 835 : 800,
    archive: withSamples ? INITIAL_ARCHIVE : [],
    remainingAnalyses: MAX_ANALYSES,
    analyzeOpponentMoves: false,
    autoSkipBestMoves: true,
    showArrows: true,
    showCoachmark: true,
    soundEnabled: false,
  };
}

function loadState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredState;
      if (parsed && parsed.accounts && Object.keys(parsed.accounts).length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage parse errors
  }
  return {
    currentUser: 'Олег',
    accounts: {
      Олег: createDefaultAccount(true),
    },
  };
}

export function App() {
  const [store, setStore] = useState<StoredState>(loadState);
  const [loginName, setLoginName] = useState('');
  const [loginError, setLoginError] = useState('');

  const [screen, setScreen] = useState<Screen>('home');
  const [unrated, setUnrated] = useState<boolean>(true);
  const [selectedMode, setSelectedMode] = useState<'bullet' | 'blitz' | 'rapid'>('rapid');
  const [opponentType, setOpponentType] = useState<'local' | 'bot'>('local');

  const [activeGame, setActiveGame] = useState<GameRecord | null>(null);
  const [simulateOffline, setSimulateOffline] = useState<boolean>(false);
  const [showAdBanner, setShowAdBanner] = useState<boolean>(true);
  const [modal, setModal] = useState<ModalKind>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore storage quota errors
    }
  }, [store]);

  const currentUser = store.currentUser;
  const currentAccount = currentUser ? store.accounts[currentUser] || createDefaultAccount(false) : null;

  const updateCurrentAccount = (updater: (acc: AccountData) => AccountData) => {
    if (!currentUser) return;
    setStore((prev) => ({
      ...prev,
      accounts: {
        ...prev.accounts,
        [currentUser]: updater(prev.accounts[currentUser] || createDefaultAccount(false)),
      },
    }));
  };

  const handleCreateAccount = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setStore((prev) => ({
      currentUser: clean,
      accounts: {
        ...prev.accounts,
        [clean]: prev.accounts[clean] || createDefaultAccount(false),
      },
    }));
    setScreen('home');
  };

  const handleSwitchAccount = (name: string) => {
    setStore((prev) => ({ ...prev, currentUser: name }));
    setScreen('home');
  };

  const handleLogout = () => {
    setStore((prev) => ({ ...prev, currentUser: null }));
    setScreen('home');
  };

  // ==================== LOGIN / REGISTER SCREEN (when logged out) ====================
  if (!currentUser || !currentAccount) {
    const existingNames = Object.keys(store.accounts);
    return (
      <div className="app-viewport">
        <div className="phone-shell">
          <div className="screen-scroll" style={{ justifyContent: 'center', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
              <AppIconLogo size={56} />
              <h1 className="h1">Вхід в акаунт</h1>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)' }}>
                Оберіть наявний профіль або створіть новий чистий акаунт для гри й аналізу.
              </p>
            </div>

            {existingNames.length > 0 && (
              <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 600 }}>Швидкий вхід</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {existingNames.map((n) => (
                    <button key={n} className="btn btn-secondary" style={{ minHeight: 38 }} onClick={() => handleSwitchAccount(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form
              className="card"
              style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (loginName.trim().length < 2) {
                  setLoginError('Введіть ім’я (мінімум 2 символи)');
                  return;
                }
                handleCreateAccount(loginName);
                setLoginName('');
                setLoginError('');
              }}
            >
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-text-secondary)' }}>
                Створити новий акаунт
              </label>
              <input
                className="input-field"
                placeholder="Наприклад, Maksym_21"
                value={loginName}
                onChange={(e) => {
                  setLoginName(e.target.value);
                  setLoginError('');
                }}
              />
              {loginError && <span style={{ fontSize: 11, color: 'var(--color-semantic-error)' }}>{loginError}</span>}
              <button type="submit" className="btn btn-primary btn-full">
                Увійти / Створити
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveToArchive = (game: GameRecord) => {
    updateCurrentAccount((acc) => {
      const exists = acc.archive.some((g) => g.id === game.id);
      return {
        ...acc,
        archive: exists ? acc.archive.map((g) => (g.id === game.id ? game : g)) : [game, ...acc.archive],
      };
    });
  };

  const requestAnalysis = (game: GameRecord) => {
    setActiveGame(game);
    if (simulateOffline) {
      setModal('offline');
      return;
    }
    if (currentAccount.remainingAnalyses <= 0) {
      setModal('limitReached');
      return;
    }
    setModal('confirmLimit');
  };

  const confirmStartAnalysis = () => {
    setModal(null);
    updateCurrentAccount((acc) => ({
      ...acc,
      remainingAnalyses: Math.max(0, acc.remainingAnalyses - 1),
    }));
    setScreen('analysis');
  };

  const handleFinishLocalGame = (game: GameRecord) => {
    updateCurrentAccount((acc) => {
      const exists = acc.archive.some((g) => g.id === game.id);
      const nextRating = game.rated
        ? Math.max(100, (acc.rating ?? 835) + game.ratingDelta)
        : acc.rating ?? 835;
      return {
        ...acc,
        rating: nextRating,
        archive: exists ? acc.archive.map((g) => (g.id === game.id ? game : g)) : [game, ...acc.archive],
      };
    });
    setActiveGame(game);
    setShowAdBanner(true);
    setScreen('result');
  };

  const showTabBar = screen === 'home' || screen === 'result' || screen === 'archive' || screen === 'settings';
  const activeTab: 'play' | 'archive' | 'more' =
    screen === 'archive' ? 'archive' : screen === 'settings' ? 'more' : 'play';

  return (
    <div className="app-viewport">
      <div className="phone-shell">
        {screen === 'home' && (
          <HomeScreen
            username={currentUser}
            userRating={currentAccount.rating ?? 835}
            unrated={unrated}
            onToggleUnrated={() => setUnrated((u) => !u)}
            selectedMode={selectedMode}
            onSelectMode={setSelectedMode}
            opponentType={opponentType}
            onSelectOpponentType={setOpponentType}
            onStartGame={(overrideOpp) => {
              if (overrideOpp) setOpponentType(overrideOpp);
              setScreen('localGame');
            }}
            onShowOnlineUnavailable={() => setModal('onlineUnavailable')}
            lastGame={currentAccount.archive[0]}
            onOpenLastGame={(g) => requestAnalysis(g)}
          />
        )}

        {screen === 'localGame' && (
          <LocalGameScreen
            userRating={currentAccount.rating ?? 835}
            unrated={unrated}
            mode={selectedMode}
            opponentType={opponentType}
            onBack={() => setScreen('home')}
            onFinishGame={handleFinishLocalGame}
          />
        )}

        {screen === 'result' && activeGame && (
          <div className="screen-scroll">
            <h1 className="h1">
              {activeGame.result === 'win'
                ? 'Перемога білими!'
                : activeGame.result === 'loss'
                  ? 'Поразка'
                  : 'Нічия'}
            </h1>

            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="mono" style={{ fontSize: 13, color: 'var(--color-brand-accent)' }}>
                {activeGame.rated
                  ? `Рейтинг: ${currentAccount.rating ?? 835} (${activeGame.ratingDelta >= 0 ? '+' : ''}${activeGame.ratingDelta})`
                  : `Без рейтингу (${currentAccount.rating ?? 835})`}
              </span>
              <span className="mono" style={{ fontSize: 13 }}>
                Ходів: {activeGame.moves.length}
              </span>
            </div>

            <button className="btn btn-primary btn-full" onClick={() => requestAnalysis(activeGame)}>
              Проаналізувати ({currentAccount.remainingAnalyses}/{MAX_ANALYSES})
            </button>

            <button className="btn btn-secondary btn-full" onClick={() => setScreen('localGame')}>
              Нова партія ({activeGame.timeControl})
            </button>

            <button className="btn btn-ghost btn-full" onClick={() => setScreen('archive')}>
              Переглянути в архіві →
            </button>

            <div style={{ flex: 1 }} />

            {showAdBanner && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--color-bg-deep)',
                  border: '1px solid var(--color-border-default)',
                  fontSize: 11,
                  color: 'var(--color-text-muted)',
                }}
              >
                <span>Реклама · Без перекриття дошки</span>
                <button
                  onClick={() => setShowAdBanner(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-semantic-info)',
                    fontWeight: 600,
                    fontSize: 11,
                    cursor: 'pointer',
                  }}
                >
                  Приховати
                </button>
              </div>
            )}
          </div>
        )}

        {screen === 'analysis' && activeGame && (
          <AnalysisScreen
            game={activeGame}
            showArrows={currentAccount.showArrows}
            showCoachmark={currentAccount.showCoachmark}
            analyzeOpponentMoves={currentAccount.analyzeOpponentMoves ?? false}
            autoSkipBestMoves={currentAccount.autoSkipBestMoves ?? true}
            onDisableCoachmark={() => updateCurrentAccount((a) => ({ ...a, showCoachmark: false }))}
            onBack={() => setScreen('home')}
            onSaveToArchive={handleSaveToArchive}
          />
        )}

        {screen === 'archive' && (
          <ArchiveScreen
            games={currentAccount.archive}
            isOffline={simulateOffline}
            onSelectGame={(g) => requestAnalysis(g)}
            onRetryOnline={() => {
              if (simulateOffline) setModal('offline');
            }}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            currentUser={currentUser}
            userRating={currentAccount.rating ?? 835}
            accounts={Object.keys(store.accounts)}
            onSwitchAccount={handleSwitchAccount}
            onCreateAccount={handleCreateAccount}
            onLogout={handleLogout}
            remainingAnalyses={currentAccount.remainingAnalyses}
            maxAnalyses={MAX_ANALYSES}
            onResetAnalyses={() => updateCurrentAccount((a) => ({ ...a, remainingAnalyses: MAX_ANALYSES }))}
            onExhaustAnalyses={() => updateCurrentAccount((a) => ({ ...a, remainingAnalyses: 0 }))}
            analyzeOpponentMoves={currentAccount.analyzeOpponentMoves ?? false}
            onToggleAnalyzeOpponent={() =>
              updateCurrentAccount((a) => ({ ...a, analyzeOpponentMoves: !(a.analyzeOpponentMoves ?? false) }))
            }
            autoSkipBestMoves={currentAccount.autoSkipBestMoves ?? true}
            onToggleAutoSkipBest={() =>
              updateCurrentAccount((a) => ({ ...a, autoSkipBestMoves: !(a.autoSkipBestMoves ?? true) }))
            }
            showArrows={currentAccount.showArrows}
            onToggleArrows={() => updateCurrentAccount((a) => ({ ...a, showArrows: !a.showArrows }))}
            showCoachmark={currentAccount.showCoachmark}
            onToggleCoachmark={() => updateCurrentAccount((a) => ({ ...a, showCoachmark: !a.showCoachmark }))}
            soundEnabled={currentAccount.soundEnabled}
            onToggleSound={() => updateCurrentAccount((a) => ({ ...a, soundEnabled: !a.soundEnabled }))}
            simulateOffline={simulateOffline}
            onToggleOffline={() => setSimulateOffline((v) => !v)}
          />
        )}

        {showTabBar && (
          <nav className="tabbar" aria-label="Головна навігація">
            <button
              className={`tab-item ${activeTab === 'play' ? 'active' : ''}`}
              onClick={() => setScreen('home')}
            >
              <IconPawn size={22} color={activeTab === 'play' ? '#81B64C' : '#9E9B97'} />
              <span>Грати</span>
            </button>
            <button
              className={`tab-item ${activeTab === 'archive' ? 'active' : ''}`}
              onClick={() => setScreen('archive')}
            >
              <IconArchive size={22} color={activeTab === 'archive' ? '#81B64C' : '#9E9B97'} />
              <span>Архів</span>
            </button>
            <button
              className={`tab-item ${activeTab === 'more' ? 'active' : ''}`}
              onClick={() => setScreen('settings')}
            >
              <IconMenu size={22} color={activeTab === 'more' ? '#81B64C' : '#9E9B97'} />
              <span>Ще</span>
            </button>
          </nav>
        )}

        {/* ==================== MODALS ==================== */}
        {modal === 'confirmLimit' && activeGame && (
          <div className="modal-overlay" onClick={() => setModal(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <h3 className="h3">Використати денний аналіз?</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: '19px' }}>
                У вас залишилося{' '}
                <strong className="mono" style={{ color: 'var(--color-brand-accent)' }}>
                  {currentAccount.remainingAnalyses}/{MAX_ANALYSES}
                </strong>{' '}
                безкоштовних аналізів на сьогодні. Проаналізувати партію проти <strong>{activeGame.opponent}</strong>?
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
                <button className="btn btn-secondary" onClick={() => setModal(null)}>
                  Скасувати
                </button>
                <button className="btn btn-primary" onClick={confirmStartAnalysis}>
                  Аналізувати
                </button>
              </div>
            </div>
          </div>
        )}

        {modal === 'limitReached' && (
          <div className="modal-overlay" onClick={() => setModal(null)}>
            <div className="modal-box warn" onClick={(e) => e.stopPropagation()}>
              <h3 className="h3" style={{ color: '#FBBF24' }}>
                Денний ліміт вичерпано (0/{MAX_ANALYSES})
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: '19px' }}>
                Ви вже використали всі безкоштовні аналізи на сьогодні. Наступні будуть доступні завтра або з підпискою.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
                <button className="btn btn-secondary" onClick={() => setModal(null)}>
                  Закрити
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    updateCurrentAccount((a) => ({ ...a, remainingAnalyses: MAX_ANALYSES }));
                    setModal(null);
                  }}
                >
                  Оновити (демо)
                </button>
              </div>
            </div>
          </div>
        )}

        {modal === 'offline' && (
          <div className="modal-overlay" onClick={() => setModal(null)}>
            <div className="modal-box err" onClick={(e) => e.stopPropagation()}>
              <h3 className="h3" style={{ color: 'var(--color-semantic-error)' }}>
                Відсутня мережа (Offline)
              </h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: '19px' }}>
                Не вдалося підключитися до сервера для синхронізації архіву. Перевірте інтернет-з’єднання або вимкніть Offline у налаштуваннях.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setModal(null);
                    setScreen('archive');
                  }}
                >
                  В архів офлайн
                </button>
                <button
                  className="btn btn-error"
                  onClick={() => {
                    setSimulateOffline(false);
                    setModal(null);
                  }}
                >
                  Спробувати ще
                </button>
              </div>
            </div>
          </div>
        )}

        {modal === 'onlineUnavailable' && (
          <div className="modal-overlay" onClick={() => setModal(null)}>
            <div className="modal-box" onClick={(e) => e.stopPropagation()}>
              <h3 className="h3">Онлайн-гра поки недоступна</h3>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--color-text-secondary)', lineHeight: '19px' }}>
                У цьому інтерактивному прототипі фокус зроблено на аналізі партій. Ви можете зіграти проти <strong>бота Stockfish</strong> або провести <strong>локальну партію</strong>.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 4 }}>
                <button className="btn btn-secondary" onClick={() => setModal(null)}>
                  Закрити
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setOpponentType('bot');
                    setModal(null);
                    setScreen('localGame');
                  }}
                >
                  Грати з ботом
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
