const LANGUAGES = [
  "javascript", "python", "java", "typescript",
  "c", "cpp", "go", "rust", "html", "css", "sql"
];

function CodeInput({ code, setCode, language, setLanguage, onReview, loading }) {
  // Calculate line numbers based on how many lines are in the textarea
  const lineCount = code.split("\n").length;
  const lineNumbers = Array.from({ length: Math.max(lineCount, 10) }, (_, i) => i + 1);

  return (
    <section className="input-section">
      <div className="panel-header">
        <span className="panel-title">Your Code</span>
        <span className="lang-badge">{language}</span>
      </div>

      <div className="code-editor">
        {/* Line numbers column */}
        <div className="line-numbers">
          {lineNumbers.map((n) => (
            <div key={n}>{n}</div>
          ))}
        </div>

        {/* Code textarea */}
        <textarea
          className="code-textarea"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={`Paste your ${language} code here...`}
          spellCheck={false}
        />
      </div>

      <div className="input-footer">
        <div className="input-left">
          <label className="select-label">Lang</label>
          <select
            className="language-select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang.charAt(0).toUpperCase() + lang.slice(1)}
              </option>
            ))}
          </select>
          <span className="char-count">{code.length} chars</span>
        </div>

        <button
          className="review-btn"
          onClick={onReview}
          disabled={loading || !code.trim()}
        >
          {loading ? (
            <span className="btn-loading">
              <span className="spinner"></span> Reviewing...
            </span>
          ) : (
            "✦ Review My Code"
          )}
        </button>
      </div>
    </section>
  );
}

export default CodeInput;