import { useContext, useLayoutEffect, useRef } from 'preact/hooks';
import type { MinigameHost } from '../../game/minigames/host';
import { DeviceContext, Kbd } from './Kbd';
import { FAILS_TO_SKIP } from '../../systems/rewards';
import { SHOP_DEMO_CONFIG } from '../../config/shopDemo';
import { CoinSvg } from './panels/shopIcons';
import '../../styles/mobile-games.css';

const labels = { win: 'THẮNG!', lose: 'THUA RỒI', draw: 'HÒA', complete: 'HOÀN THÀNH!', quit: 'ĐÃ BỎ QUA' };
const subLabels = {
  win: 'Làm tốt lắm!',
  lose: 'Thử lại lần nữa nhé.',
  draw: 'Bất phân thắng bại!',
  complete: 'Nhiệm vụ đã hoàn tất.',
  quit: 'Bạn có thể chơi lại bất cứ lúc nào.',
};

export function MinigameFrame({ host, onExit }: { host: MinigameHost; onExit?: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const touch = useContext(DeviceContext) === 'touch';
  const play = () => { if (root.current) host.play(root.current); };
  useLayoutEffect(() => {
    if (host.seen) play();
  }, [host]);
  const rules = host.overlay === 'help' || (!host.overlay && host.phase === 'rules');
  /** Luật dài (Gấp thuyền...): thẻ dùng hết bề ngang trên điện thoại ngang để không phải cuộn (styles/mobile-games.css). */
  const rulesLong = rules && (touch ? host.game.rules.touch_lines ?? host.game.rules.lines : host.game.rules.lines).join('').length > 180;
  const res = host.phase === 'result' ? host.result : undefined;
  /** Thưởng / đếm thua của lượt vừa xong (GDD §13). Đếm thua chỉ hiện khi lượt chưa đạt. */
  const coin = res ? host.outcome?.coin ?? 0 : 0;
  const fails = res && host.outcome && !host.outcome.passed ? host.outcome.fails : 0;
  /** Đang chơi: điện thoại ngang xếp bàn chơi bên trái, cột tên trò + nút bên phải (styles/mobile-games.css). Laptop không có luật nào cho lớp này. */
  const playing = host.phase === 'playing' && !host.overlay;
  return <div class="g-mg-backdrop">
    <section class={`g-card g-mg-card ${playing ? 'is-playing ' : ''}${rulesLong ? 'has-long-rules ' : ''}${res ? `phase-result res-${res.result}` : ''}`} role="dialog" aria-modal="true" aria-label={host.game.title} data-testid="minigame">
      <div class="g-mg-head">
        <h2>{host.game.title}</h2>
        {host.game.kind && <span class="tag">{host.game.kind}</span>}
      </div>
      {rules && <div class="g-mg-rules">
        {host.game.rules.image && <img src={host.game.rules.image} alt="" style={{ maxWidth: '100%' }} />}
        {(touch ? host.game.rules.touch_lines ?? host.game.rules.lines : host.game.rules.lines).map(line => <p key={line}>{line}</p>)}
      </div>}
      <div ref={root} class="g-mg-board" hidden={!playing} />
      {host.overlay ? <>
        <h3>{host.overlay === 'menu' ? 'Tạm dừng' : 'Luật chơi'}</h3>
        <div class="g-row">
          <button onClick={() => host.toggleOverlay(host.overlay!)}>Quay lại</button>
          {host.overlay === 'menu' && host.phase === 'playing' && <button data-act="minigame-quit" onClick={() => host.quit()}>Bỏ ván</button>}
          {host.overlay === 'menu' && host.phase !== 'playing' && host.closable && <button data-act="minigame-close" onClick={() => host.quit()}>Về Kho</button>}
          {host.overlay === 'menu' && onExit && <button data-act="menu-exit" onClick={onExit}>Thoát game</button>}
        </div>
      </> : <>
        {host.phase === 'rules' && <div class="g-row">
          {host.closable && <button data-act="minigame-close" onClick={() => host.quit()}>Về Kho</button>}
          <button class="primary" data-act="minigame-done" onClick={play}>Bắt đầu</button>
        </div>}
        {host.phase === 'playing' && <div class="g-row g-mg-tools">
          <button aria-label="Luật chơi" onClick={() => host.toggleOverlay('help')}>?</button>
          <button data-act="minigame-quit" onClick={() => host.quit()}>Bỏ ván</button>
          <button onClick={() => host.toggleOverlay('menu')}>Menu <Kbd>Esc</Kbd></button>
        </div>}
        {res && <div class="g-mg-result" data-result={res.result}>
          <div class="g-mg-stamp-wrap">
            <h3 class={`g-mg-stamp st-${res.result}`}>{labels[res.result]}</h3>
          </div>
          <p class="g-mg-sub">{subLabels[res.result]}</p>
          {coin > 0 && <p class="g-mg-coin" data-testid="minigame-coin" title={SHOP_DEMO_CONFIG.demo_wallet.coin_label}>
            +{coin} <CoinSvg size={20} /><span class="g-sr-only"> {SHOP_DEMO_CONFIG.demo_wallet.coin_label}</span>
          </p>}
          {fails > 0 && <p class="g-mg-fails" data-testid="minigame-fails">
            {host.canSkip ? `Đã thua ${fails} lần — có thể bỏ qua.` : `Thua ${fails}/${FAILS_TO_SKIP} lần — thua ${FAILS_TO_SKIP} lần sẽ mở Bỏ qua.`}
          </p>}
          {(res.stars !== undefined || res.score !== undefined) && (
            <div class="g-mg-stats">
              {res.stars !== undefined && (
                <div class="g-mg-stat" aria-label={`Sao: ${res.stars}`}>
                  <span class="g-mg-stars">{'★'.repeat(Math.max(0, Math.min(3, res.stars)))}{'☆'.repeat(Math.max(0, 3 - Math.min(3, res.stars)))}</span>
                </div>
              )}
              {res.score !== undefined && (
                <div class="g-mg-stat">
                  <small>Điểm</small>
                  <b>{res.score}</b>
                </div>
              )}
            </div>
          )}
          <div class="g-mg-actions">
            {host.canNext ? <>
              <button data-act="minigame-retry" onClick={play}>Chơi lại</button>
              <button class="primary" data-act="minigame-done" onClick={() => host.next()}>Đi tiếp</button>
            </> : <>
              {host.canSkip && <button data-act="minigame-skip" onClick={() => host.skip()}>Bỏ qua</button>}
              <button class="primary" data-act="minigame-retry" onClick={play}>Chơi lại</button>
            </>}
          </div>
        </div>}
      </>}
    </section>
  </div>;
}
