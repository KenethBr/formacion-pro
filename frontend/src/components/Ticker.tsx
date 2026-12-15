/** Cinta marquesina decorativa con los servicios AWS Serverless que respaldan FormaciónPro. */

import { PixelSprite } from './PixelSprite';
import type { SpriteName } from '../lib/sprites';

const TICKER_ITEMS: Array<{ sprite: SpriteName; text: string }> = [
  { sprite: 'cloud', text: 'AWS CLOUDFRONT + S3 OAC' },
  { sprite: 'bolt', text: 'LAMBDA NODE.JS 22 ARM64' },
  { sprite: 'floppy', text: 'DYNAMODB SINGLE-TABLE' },
  { sprite: 'coin', text: 'COGNITO JWT + ROLES' },
  { sprite: 'pad', text: 'EVENTBRIDGE + SNS' },
  { sprite: 'pc', text: 'UNIVERSIDAD INTERAMERICANA DE PANAMÁ' },
  { sprite: 'star', text: 'TALLERES EN VIVO' },
];

/** Marquesina horizontal infinita marcada como `aria-hidden` para no distraer lectores de pantalla. */
export function Ticker() {
  // Duplica la lista para lograr un bucle CSS continuo sin saltos visibles
  const repeated = [...TICKER_ITEMS, ...TICKER_ITEMS];

  return (
    <div className="pixel-ticker" aria-hidden="true">
      <div className="pixel-ticker-track">
        {repeated.map((item, idx) => (
          <span key={`${item.text}-${idx}`} className="pixel-ticker-item">
            <PixelSprite name={item.sprite} size={14} />
            <span>{item.text}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
