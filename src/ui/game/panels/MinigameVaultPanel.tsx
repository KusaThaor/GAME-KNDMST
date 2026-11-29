import { useState } from 'preact/hooks';
import { VAULT_DIFFICULTIES, VAULT_NPCS } from '../../../config/minigameVault';
import type { MinigameDifficulty } from '../../../core/save';
import { playSfx } from '../../../game/sfx';
import { Pop } from '../overlays/NoticeModal';
import type { UiActions, UiState } from '../store';
import { CoinSvg } from './shopIcons';

export function MinigameVaultPanel({ s, a }: { s: UiState; a: UiActions }) {
  const vault = s.vault;
  const [tab, setTab] = useState<'games' | 'daily'>('games');
  const [difficulty, setDifficulty] = useState<MinigameDifficulty>('normal');
  const [opponentId, setOpponentId] = useState<string>('chr_duc');

  if (!vault) return null;

  return (
    <Pop class="g-panel g-vault-panel" testid="panel-vault">
      <header class="g-row g-space-between" style={{ marginBottom: '12px', alignItems: 'center' }}>
        <div>
          <h2 style={{ margin: 0 }}>🎮 Kho Trò Chơi & Nhiệm Vụ Ngày</h2>
          <p class="g-sub" style={{ margin: '2px 0 0', opacity: 0.8 }}>
            Chơi lại các minigame đã mở khoá và hoàn thành nhiệm vụ để nhận Xu Kỷ Niệm
          </p>
        </div>
        <div class="g-row" style={{ alignItems: 'center', gap: '8px' }}>
          <span class="g-wallet-pill coin" title="Số dư Xu Kỷ Niệm">
            <CoinSvg size={16} /> <b>{vault.wallet.coin}</b>
          </span>
          {s.shopDemo && (
            <button type="button" data-act="vault-open-shop" onClick={() => { playSfx('sfx_tick'); a.openPanel('shop'); }}>
              Tiệm Ký Ức
            </button>
          )}
          <button type="button" data-act="close" onClick={a.closePanel}>Đóng</button>
        </div>
      </header>

      <div class="g-row" style={{ gap: '8px', marginBottom: '14px' }}>
        <button
          type="button"
          class={tab === 'games' ? 'primary' : ''}
          data-act="vault-tab-games"
          onClick={() => { playSfx('sfx_tick'); setTab('games'); }}
        >
          Kho Minigame ({vault.games.filter((g) => g.unlocked).length}/{vault.games.length})
        </button>
        <button
          type="button"
          class={tab === 'daily' ? 'primary' : ''}
          data-act="vault-tab-daily"
          onClick={() => { playSfx('sfx_tick'); setTab('daily'); }}
        >
          Nhiệm Vụ Ngày {vault.claimableCount > 0 ? `(${vault.claimableCount} có thể nhận)` : ''}
        </button>
      </div>

      {tab === 'games' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '62vh', overflowY: 'auto', paddingRight: '4px' }}>
          <div class="g-card" style={{ padding: '10px 12px', display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'center', background: 'rgba(255,255,255,0.65)' }}>
            <div class="g-row" style={{ gap: '6px', alignItems: 'center' }}>
              <strong style={{ fontSize: '13px' }}>Độ khó NPC:</strong>
              {VAULT_DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  class={difficulty === d.id ? 'primary' : ''}
                  data-act={`vault-diff-${d.id}`}
                  title={d.desc}
                  onClick={() => { playSfx('sfx_tick'); setDifficulty(d.id); }}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div class="g-row" style={{ gap: '6px', alignItems: 'center' }}>
              <strong style={{ fontSize: '13px' }}>Đối thủ:</strong>
              {VAULT_NPCS.map((npc) => (
                <button
                  key={npc.id}
                  type="button"
                  class={opponentId === npc.id ? 'primary' : ''}
                  data-act={`vault-npc-${npc.id}`}
                  title={npc.tagline}
                  onClick={() => { playSfx('sfx_tick'); setOpponentId(npc.id); }}
                >
                  {npc.name}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '10px' }}>
            {vault.games.map((g) => (
              <article
                key={g.id}
                class="g-card"
                data-vault-game={g.id}
                style={{
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '8px',
                  opacity: g.unlocked ? 1 : 0.62,
                }}
              >
                <div>
                  <div class="g-row g-space-between" style={{ alignItems: 'center' }}>
                    <strong style={{ fontSize: '15px' }}>{g.icon} {g.title}</strong>
                    <span class="tag">{g.unlocked ? 'Đã mở' : '🔒 Khoá'}</span>
                  </div>
                  <p style={{ margin: '6px 0', fontSize: '13px', opacity: 0.85 }}>{g.description}</p>
                  {g.unlocked ? (
                    <div style={{ fontSize: '12px', opacity: 0.78 }}>
                      Đã chơi: <b>{g.plays}</b> · Thắng: <b>{g.wins}</b>
                      {g.bestScore > 0 && <> · Kỷ lục: <b>{g.bestScore}</b></>}
                    </div>
                  ) : (
                    <div style={{ fontSize: '12px', color: '#8a5a2b' }}>{g.unlockHint}</div>
                  )}
                </div>

                {g.unlocked ? (
                  <button
                    type="button"
                    class="primary"
                    data-act={`vault-play-${g.id}`}
                    onClick={() => {
                      playSfx('sfx_tick');
                      a.playVaultMinigame(
                        g.id,
                        g.supportsNpc ? opponentId : g.defaultOpponentId,
                        g.supportsDifficulty ? difficulty : 'normal',
                      );
                    }}
                  >
                    {g.supportsNpc ? `Đấu ngay (${VAULT_DIFFICULTIES.find((d) => d.id === difficulty)?.label})` : 'Chơi lại'}
                  </button>
                ) : (
                  <button type="button" disabled>Chưa mở khoá</button>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {tab === 'daily' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '62vh', overflowY: 'auto' }}>
          {vault.dailyQuests.map((q) => {
            const done = q.progress >= q.target;
            return (
              <div
                key={q.id}
                class="g-card"
                data-daily-quest={q.id}
                style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}
              >
                <div style={{ flex: 1 }}>
                  <div class="g-row" style={{ gap: '8px', alignItems: 'center' }}>
                    <strong>{q.title}</strong>
                    <span class="tag" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <CoinSvg size={13} /> +{q.rewardCoin} Xu
                    </span>
                  </div>
                  <p style={{ margin: '4px 0 6px', fontSize: '13px', opacity: 0.85 }}>{q.description}</p>
                  <div style={{ fontSize: '12px', opacity: 0.8 }}>
                    Tiến độ: <b>{q.progress}/{q.target}</b>
                  </div>
                </div>
                {q.claimed ? (
                  <button type="button" disabled>Đã nhận</button>
                ) : done ? (
                  <button
                    type="button"
                    class="primary"
                    data-act={`claim-daily-${q.id}`}
                    onClick={() => { playSfx('sfx_tick'); a.claimDailyQuest(q.id); }}
                  >
                    Nhận +{q.rewardCoin} Xu
                  </button>
                ) : (
                  <button type="button" onClick={() => setTab('games')}>Đi chơi</button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Pop>
  );
}
