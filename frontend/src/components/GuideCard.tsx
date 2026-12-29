import type { CareGuide } from '@heart-iot/contracts/care-guides';
import '../styles/guide.css';

/**
 * Hướng dẫn chăm sóc soạn sẵn (FR-23): khi nào gọi 115, việc nên làm, việc nên tránh, rồi nguồn.
 * Nội dung hiện nguyên văn từ thư viện; không có câu nào do AI viết.
 */
export function GuideCard({ guide, heading }: { guide: CareGuide; heading?: string }) {
  return (
    <section className="guide" aria-label={heading ?? guide.title}>
      <h3 className="guide__title">{heading ?? guide.title}</h3>
      {guide.urgent ? (
        <div className="guide__urgent">
          <p>{guide.urgent}</p>
          <a className="button button--danger button--md" href="tel:115">
            Gọi 115
          </a>
        </div>
      ) : null}
      <ol className="guide__steps">
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide.avoid.length > 0 ? (
        <ul className="guide__avoid" aria-label="Không nên">
          {guide.avoid.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      <p className="guide__sources">
        Tóm lại từ{' '}
        {guide.sources.map((source, index) => (
          <span key={source.url}>
            {index > 0 ? ', ' : ''}
            <a href={source.url} target="_blank" rel="noreferrer" title={source.title}>
              {source.publisher}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}
