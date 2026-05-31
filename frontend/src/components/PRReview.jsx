import { useState } from "react";

function PRReview({ githubToken }) {
  const [repos, setRepos] = useState([]);
  const [prs, setPrs] = useState([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [selectedPR, setSelectedPR] = useState(null);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [loadingPRs, setLoadingPRs] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);
  const [postingReview, setPostingReview] = useState(false);
  const [postedReview, setPostedReview] = useState(null);

  const fetchRepos = async () => {
    setLoadingRepos(true);
    try {
      const response = await fetch(
        `http://localhost:8000/github/repos?token=${githubToken}`
      );
      const data = await response.json();
      setRepos(data);
    } catch (err) {
      setError("Failed to fetch repos.");
    } finally {
      setLoadingRepos(false);
    }
  };

  const handleRepoChange = async (repoFullName) => {
    setSelectedRepo(repoFullName);
    setSelectedPR(null);
    setPrs([]);
    setResult(null);
    setError("");
    setPostedReview(null);
    if (!repoFullName) return;

    setLoadingPRs(true);
    try {
      const response = await fetch(
        `http://localhost:8000/github/prs?repo=${repoFullName}&token=${githubToken}`
      );
      const data = await response.json();
      setPrs(data);
      if (data.length === 0) setError("No open PRs found for this repo.");
    } catch (err) {
      setError("Failed to fetch PRs.");
    } finally {
      setLoadingPRs(false);
    }
  };

  const handlePRReview = async () => {
    if (!selectedPR) return;
    setLoading(true);
    setError("");
    setResult(null);
    setPostedReview(null);

    try {
      const response = await fetch("http://localhost:8000/pr/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pr_url: selectedPR.url,
          token: githubToken,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to review PR");
      setResult(data);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  // Post inline review to GitHub
  const handlePostInlineReview = async () => {
    if (!result || !selectedPR) return;
    setPostingReview(true);
    setError("");

    try {
      const response = await fetch("http://localhost:8000/github/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: selectedRepo,
          pr_number: selectedPR.number,
          commit_sha: result.commit_sha,
          inline_comments: result.inline_comments,
          token: githubToken,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Failed to post review");
      setPostedReview(data.results);
    } catch (err) {
      setError(err.message || "Failed to post review.");
    } finally {
      setPostingReview(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(result.review);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatReview = (text) => {
    return text.split("\n").map((line, i) => {
      if (line.startsWith("## ")) {
        return <h3 key={i} className="review-heading">{line.replace("## ", "")}</h3>;
      } else if (line.startsWith("### ")) {
        return <h4 key={i} className="review-subheading">{line.replace("### ", "")}</h4>;
      } else if (line.trim() === "") {
        return <br key={i} />;
      } else {
        return <p key={i} className="review-line">{line}</p>;
      }
    });
  };

  if (!githubToken) {
    return (
      <div className="pr-review">
        <div className="pr-input-section">
          <div className="pr-title">PR Review Agent</div>
          <div className="pr-subtitle">
            ⚠️ Please connect your GitHub account to use PR Review.
          </div>
        </div>
      </div>
    );
  }

  if (repos.length === 0 && !loadingRepos && githubToken) {
    fetchRepos();
  }

  return (
    <div className="pr-review">

      {/* Selection card */}
      <div className="pr-input-section">
        <div className="pr-title">PR Review Agent</div>
        <div className="pr-subtitle">
          ✅ Connected — select a repo and PR to review
        </div>

        <div className="pr-selectors">
          <div className="selector-group">
            <label className="selector-label">Repository</label>
            <select
              className="selector-select"
              value={selectedRepo}
              onChange={(e) => handleRepoChange(e.target.value)}
              disabled={loadingRepos}
            >
              <option value="">
                {loadingRepos ? "Loading repos..." : "Select a repository"}
              </option>
              {repos.map((repo) => (
                <option key={repo.full_name} value={repo.full_name}>
                  {repo.full_name} {repo.private ? "🔒" : ""}
                </option>
              ))}
            </select>
          </div>

          {selectedRepo && (
            <div className="selector-group">
              <label className="selector-label">Pull Request</label>
              <select
                className="selector-select"
                value={selectedPR ? selectedPR.number : ""}
                onChange={(e) => {
                  const pr = prs.find(
                    (p) => p.number === parseInt(e.target.value)
                  );
                  setSelectedPR(pr);
                  setResult(null);
                  setPostedReview(null);
                }}
                disabled={loadingPRs}
              >
                <option value="">
                  {loadingPRs
                    ? "Loading PRs..."
                    : prs.length === 0
                    ? "No open PRs"
                    : "Select a PR"}
                </option>
                {prs.map((pr) => (
                  <option key={pr.number} value={pr.number}>
                    #{pr.number} — {pr.title} (@{pr.user})
                  </option>
                ))}
              </select>
            </div>
          )}

          {selectedPR && (
            <button
              className="review-btn"
              onClick={handlePRReview}
              disabled={loading}
            >
              {loading ? (
                <span className="btn-loading">
                  <span className="spinner"></span> Reviewing...
                </span>
              ) : (
                "Review PR →"
              )}
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && !loading && (
        <div className="output-error">
          <span>⚠️</span>
          <p>{error}</p>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="output-loading">
          <div className="loading-dots">
            <span></span><span></span><span></span>
          </div>
          <p>Fetching PR and reviewing with Claude...</p>
        </div>
      )}

      {/* Results */}
      {result && !loading && (
        <div className="pr-result">

          {/* PR Stats */}
          <div className="pr-stats">
            <div className="pr-stat">
              <span className="stat-label">PR Title</span>
              <span className="stat-value">{result.pr_title}</span>
            </div>
            <div className="pr-stat">
              <span className="stat-label">Author</span>
              <span className="stat-value">@{result.author}</span>
            </div>
            <div className="pr-stat">
              <span className="stat-label">Files Changed</span>
              <span className="stat-value">{result.changed_files}</span>
            </div>
            <div className="pr-stat">
              <span className="stat-label">Additions</span>
              <span className="stat-value additions">+{result.additions}</span>
            </div>
            <div className="pr-stat">
              <span className="stat-label">Deletions</span>
              <span className="stat-value deletions">-{result.deletions}</span>
            </div>
          </div>

          {/* Review output */}
          <div className="pr-review-output">
            <div className="panel-header">
              <span className="panel-title">Claude's Review</span>
              <button
                className={`copy-btn ${copied ? "copied" : ""}`}
                onClick={handleCopy}
              >
                {copied ? "✓ Copied" : "⎘ Copy"}
              </button>
            </div>
            <div style={{ padding: "1.25rem" }}>
              {formatReview(result.review)}
            </div>
          </div>

          {/* Inline comments preview */}
          {result.inline_comments && result.inline_comments.length > 0 && (
            <div className="pr-review-output">
              <div className="panel-header">
                <span className="panel-title">
                  Inline Comments ({result.inline_comments.length})
                </span>
              </div>
              <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {result.inline_comments.map((c, i) => (
                  <div key={i} className="inline-comment-preview">
                    <div className="inline-comment-file">
                      📄 {c.filename}
                      {c.line && (
                        <span className="inline-comment-line">line {c.line}</span>
                      )}
                      {!c.line && (
                        <span className="inline-comment-line file-level">file-level</span>
                      )}
                    </div>
                    <textarea
                      className="comment-textarea"
                      rows={3}
                      value={result.inline_comments[i].comment}
                      onChange={(e) => {
                        const updated = [...result.inline_comments];
                        updated[i] = { ...updated[i], comment: e.target.value };
                        setResult((prev) => ({ ...prev, inline_comments: updated }));
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Post to GitHub button */}
              <div style={{ padding: "0 1.25rem 1.25rem", display: "flex", alignItems: "center", gap: "1rem" }}>
                {postedReview ? (
                  <div className="posted-review-links">
                    ✅ Posted to GitHub!
                    {postedReview.map((r, i) => (
                      <a  
                        key={i}
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="comment-posted"
                      >
                        View {r.type === "inline" ? "Inline Review" : "File Comments"} →
                      </a>
                    ))}
                  </div>
                ) : (
                  <button
                    className="post-comment-btn"
                    onClick={handlePostInlineReview}
                    disabled={postingReview}
                  >
                    {postingReview ? (
                      <span className="btn-loading">
                        <span className="spinner"></span> Posting to GitHub...
                      </span>
                    ) : (
                      "🐙 Post Inline Review to GitHub"
                    )}
                  </button>
                )}
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  );
}

export default PRReview;