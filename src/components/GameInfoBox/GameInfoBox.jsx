import { Building2, Calendar, Monitor, Zap } from 'lucide-react';
import { hasGameInfo, hypeColor } from '@/lib/gameInfo';
import './GameInfoBox.css';

// กล่องข้อมูลเกมในหน้าข่าว (หมวดเกมเร็วๆ นี้)
export default function GameInfoBox({ info, fallbackName }) {
  if (!hasGameInfo(info)) return null;
  const color = hypeColor(info.hype);

  return (
    <aside className="game-info-box" aria-label="ข้อมูลเกม">
      <div className="game-info-box__name">{info.name || fallbackName}</div>
      <dl className="game-info-box__list">
        {info.developer && (
          <div>
            <dt><Building2 size={14} /> ผู้พัฒนา</dt>
            <dd>{info.developer}</dd>
          </div>
        )}
        {info.releaseDate && (
          <div>
            <dt><Calendar size={14} /> วางจำหน่าย</dt>
            <dd>{info.releaseDate}</dd>
          </div>
        )}
        {info.platforms?.length > 0 && (
          <div>
            <dt><Monitor size={14} /> แพลตฟอร์ม</dt>
            <dd>{info.platforms.join(', ')}</dd>
          </div>
        )}
      </dl>
      {info.hype > 0 && (
        <div className="game-info-box__hype">
          <div className="game-info-box__hype-label">
            <span><Zap size={13} /> Hype Level</span>
            <strong style={{ color }}>{info.hype}%</strong>
          </div>
          <div className="game-info-box__hype-track">
            <span style={{ width: `${info.hype}%`, background: color }} />
          </div>
        </div>
      )}
    </aside>
  );
}
