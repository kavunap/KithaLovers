import { Link } from 'react-router-dom';

export default function Brand() {
  return <Link to="/" className="brand" aria-label="KithaLovers home"><img className="brand-logo-icon" src="/icon.svg" alt=""/><span>Kitha<span className="brand-light">Lovers</span></span></Link>;
}
