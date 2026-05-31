function Header({ githubUser, onGithubLogin, onLogout, mode, setMode }) {
  return (
    <header className="header">
      <div className="header-inner">

        <div className="logo">
          <div className="logo-dot"></div>
          CodeReview<span className="logo-ai">AI</span>
        </div>

        <div className="mode-switcher">
          <button
            className={`mode-btn ${mode === "code" ? "active" : ""}`}
            onClick={() => setMode("code")}
          >
            Code Review
          </button>
          <button
            className={`mode-btn ${mode === "pr" ? "active" : ""}`}
            onClick={() => setMode("pr")}
          >
            PR Review
          </button>
        </div>

        <div className="github-section">
          {githubUser ? (
            <div className="github-user">
              <img
                src={githubUser.avatar_url}
                alt={githubUser.login}
                className="github-avatar"
              />
              <span className="github-username">{githubUser.login}</span>
              <button className="logout-btn" onClick={onLogout}>
                Logout
              </button>
            </div>
          ) : (
            <button className="github-btn" onClick={onGithubLogin}>
              🐙 Connect GitHub
            </button>
          )}
        </div>

      </div>
    </header>
  );
}

export default Header;