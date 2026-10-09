import { REGIONS, REGION_GROUPS, disabledFor, type Sex } from '@/lib/hub/regions';
import s from './hub.module.css';

interface Props {
  sex: Sex;
  region: string | null;
  onRegion: (id: string | null) => void;
}

/** Every region as a button, grouped head to toe, so none depends on spotting its dot on the body. */
export default function RegionList({ sex, region, onRegion }: Props) {
  return (
    <div className={s.regionList}>
      {REGION_GROUPS.map((g) => (
        <div key={g} className={s.regionGroup}>
          <p className={s.regionGroupName}>{g}</p>
          <div className={s.chips}>
            {REGIONS.filter((r) => r.group === g).map((r) => {
              const off = disabledFor(r, sex);
              const on = region === r.id;
              return (
                <button key={r.id} className={s.chip} aria-pressed={on} disabled={off} title={off ? `Not on the ${sex} body` : undefined} onClick={() => onRegion(on ? null : r.id)}>
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
