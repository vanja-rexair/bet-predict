import type { FbMarketInfo } from '../../../../engine/src/football/types.ts';
import { Explain } from '../../components/ui.tsx';
import { explainMarket, marketName } from './markets.ts';
import { t } from '../../i18n/index.ts';

/** Naziv odluke sa objašnjenjem, a posle meča i sa golovima po kojima je ocenjena. */
export function PickName({ id, market, home, away, score }: { id: string; market: FbMarketInfo | undefined; home: string; away: string; score?: { hg: number; ag: number } | null }) {
  const name = marketName(market, id), text = explainMarket(id);
  if (!text) return <>{name}</>;
  return (
    <Explain tip={<>
      <strong>{name}</strong><br />{text}
      <br /><span className="muted">{score ? t(`Goals: home ${home} ${score.hg}, away ${away} ${score.ag}.`, `Golovi: domaćin ${home} ${score.hg}, gost ${away} ${score.ag}.`) : t(`Home: ${home}, away: ${away}.`, `Domaćin je ${home}, gost ${away}.`)}</span>
    </>}>{name}</Explain>
  );
}
