import appIcon from '../../../app-icon.svg';

/** Memakai berkas yang sama dengan sumber ikon aplikasi, supaya keduanya selalu serupa. */
export function BrandMark() {
    return <img className="brand-mark" src={appIcon} alt="" draggable={false} />;
}
