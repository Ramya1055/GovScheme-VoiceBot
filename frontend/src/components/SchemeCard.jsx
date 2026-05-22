import { Link } from "react-router-dom";

export default function SchemeCard({ scheme }) {
  return (
    <article className="scheme-card">
      <div className="scheme-card__meta">
        <span className="badge badge--level">{scheme.level}</span>
        <span className="badge badge--cat">{scheme.category}</span>
      </div>
      <h2 className="scheme-card__title">
        <Link to={`/scheme/${encodeURIComponent(scheme.id)}`}>
          {scheme.scheme_name}
        </Link>
      </h2>
      <p className="scheme-card__desc">{scheme.description}</p>
      <Link
        className="scheme-card__link"
        to={`/scheme/${encodeURIComponent(scheme.id)}`}
      >
        View details →
      </Link>
    </article>
  );
}
