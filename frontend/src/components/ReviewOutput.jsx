import { useState } from "react";

function ReviewOutput({ review, loading, error }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(review);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatReview = (text) => {
    return text.split("\n").map((line, i) => {
      if (line.startsWith("## ")) {
        return <h3 key={i} className="review-heading">{line.replace("## ", "")}</h3>;
      } else if (line.startsWith("```")) {
        return null;
      } else if (line.trim() === "") {
        return <br key={i} />;
      } else {
        return <p key={i} className="review-line">{line}</p>;
      }
    });
  };

  return (
    <section className="output-section">
      <div className="panel-header">
        <span className="panel-title">AI Review</span>
        {review && (
          <button
            className={`copy-btn ${copied ? "copied" : ""}`}
            onClick={handleCopy}
          >
            {copied ? "✓ Copied" : "⎘ Copy"}
          </button>
        )}
      </div>

      <div className="output-body">
        {loading && (
          <div className="output-loading">
            <div className="loading-dots">
              <span></span><span></span><span></span>
            </div>
            <p>Claude is reviewing your code...</p>
          </div>
        )}

        {error && !loading && (
          <div className="output-error">
            <span>⚠️</span>
            <p>{error}</p>
          </div>
        )}

        {review && !loading && !error && (
          <div className="output-review">
            {formatReview(review)}
          </div>
        )}

        {!review && !loading && !error && (
          <div className="output-empty">
            <span className="empty-icon">🔍</span>
            <p>Your code review will appear here.</p>
            <p className="empty-sub">Paste code on the left and click Review.</p>
          </div>
        )}
      </div>
    </section>
  );
}

export default ReviewOutput;