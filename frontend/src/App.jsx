import { useState, useEffect } from "react";
import CodeInput from "./components/CodeInput";
import ReviewOutput from "./components/ReviewOutput";
import Header from "./components/Header";
import PRReview from "./components/PRReview";
import "./App.css";

function App() {
  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [review, setReview] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [githubToken, setGithubToken] = useState(null);
  const [githubUser, setGithubUser] = useState(null);
  const [mode, setMode] = useState("code");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("github_token");

    if (token) {
      setGithubToken(token);
      // Clean token from URL
      window.history.replaceState({}, "", "/");
      // Fetch user profile
      fetchGithubUser(token);
      // ✅ Automatically switch to PR Review page after GitHub login
      setMode("pr");
    }
  }, []);

  const fetchGithubUser = async (token) => {
    try {
      const response = await fetch(
        `http://localhost:8000/auth/user?token=${token}`
      );
      const data = await response.json();
      setGithubUser(data);
    } catch (err) {
      console.error("Failed to fetch GitHub user", err);
    }
  };

  const handleGithubLogin = async () => {
    const response = await fetch("http://localhost:8000/auth/github");
    const data = await response.json();
    window.location.href = data.url;
  };

  const handleLogout = () => {
    setGithubToken(null);
    setGithubUser(null);
    setMode("code");
    alert("Logged out! To switch GitHub accounts, also log out of github.com first.");
  };

  const handleReview = async () => {
    if (!code.trim()) return;
    setLoading(true);
    setError("");
    setReview("");
    try {
      const response = await fetch("http://localhost:8000/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, language }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "API request failed");
      setReview(data.review);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app">
      <Header
        githubUser={githubUser}
        onGithubLogin={handleGithubLogin}
        onLogout={handleLogout}
        mode={mode}
        setMode={setMode}
      />
      <main className="main">
        {mode === "code" ? (
          <>
            <CodeInput
              code={code}
              setCode={setCode}
              language={language}
              setLanguage={setLanguage}
              onReview={handleReview}
              loading={loading}
            />
            <ReviewOutput review={review} loading={loading} error={error} />
          </>
        ) : (
          <PRReview githubToken={githubToken} />
        )}
      </main>
    </div>
  );
}

export default App;