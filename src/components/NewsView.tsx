interface NewsItem {
  id: string
  title: string
  body: string
  date: string
  tag?: string
}

export function NewsView({ news }: { news: NewsItem[] }) {
  return (
    <div className="page">
      <h1 className="page-title">News</h1>
      <p className="page-sub">
        Updates from the bundled Turbo feed. Original Turbo branding only — no third-party launcher
        assets.
      </p>
      <div className="news-grid">
        {news.map((item) => (
          <article key={item.id} className="news-card">
            {item.tag && <span className="tag">{item.tag}</span>}
            <h3>{item.title}</h3>
            <p>{item.body}</p>
            <div className="news-date">{item.date}</div>
          </article>
        ))}
      </div>
    </div>
  )
}
