from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from anthropic import Anthropic
from dotenv import load_dotenv
import httpx
import os
import json

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

client = Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

GITHUB_CLIENT_ID = os.getenv("GITHUB_CLIENT_ID")
GITHUB_CLIENT_SECRET = os.getenv("GITHUB_CLIENT_SECRET")

# ===== CODE REVIEW =====
class ReviewRequest(BaseModel):
    code: str
    language: str

@app.post("/review")
def review_code(request: ReviewRequest):
    prompt = f"""You are an expert code reviewer. Review the following {request.language} code.

Provide feedback in this exact format:
## Overall Assessment
(1-2 sentence summary)

## Issues Found
(list any bugs, errors, or problems)

## Suggestions
(list improvements and best practices)

## Corrected Code
(provide the improved version of the code)

Here is the code to review:
{request.code}
"""
    message = client.messages.create(
        model="claude-haiku-4-5",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}]
    )
    return {"review": message.content[0].text}


# ===== GITHUB AUTH =====
@app.get("/auth/github")
def github_login():
    github_url = (
        f"https://github.com/login/oauth/authorize"
        f"?client_id={GITHUB_CLIENT_ID}"
        f"&scope=repo"
        f"&prompt=consent"
        f"&login="
    )
    return {"url": github_url}

@app.get("/auth/callback")
async def github_callback(code: str):
    async with httpx.AsyncClient() as http:
        token_response = await http.post(
            "https://github.com/login/oauth/access_token",
            headers={"Accept": "application/json"},
            data={
                "client_id": GITHUB_CLIENT_ID,
                "client_secret": GITHUB_CLIENT_SECRET,
                "code": code,
            }
        )
    token_data = token_response.json()
    access_token = token_data.get("access_token")
    if not access_token:
        raise HTTPException(status_code=400, detail="GitHub auth failed")
    return RedirectResponse(url=f"http://localhost:5173?github_token={access_token}")

@app.get("/auth/user")
async def get_github_user(token: str):
    async with httpx.AsyncClient() as http:
        user_response = await http.get(
            "https://api.github.com/user",
            headers={"Authorization": f"Bearer {token}"}
        )
    return user_response.json()


# ===== GITHUB REPOS & PRS =====
@app.get("/github/repos")
async def get_repos(token: str):
    async with httpx.AsyncClient() as http:
        response = await http.get(
            "https://api.github.com/user/repos",
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json"
            },
            params={"sort": "updated", "per_page": 50, "type": "all"}
        )
    repos = response.json()
    return [
        {
            "name": r["name"],
            "full_name": r["full_name"],
            "private": r["private"],
            "updated_at": r["updated_at"]
        }
        for r in repos if isinstance(r, dict)
    ]

@app.get("/github/prs")
async def get_prs(repo: str, token: str):
    async with httpx.AsyncClient() as http:
        response = await http.get(
            f"https://api.github.com/repos/{repo}/pulls",
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json"
            },
            params={"state": "open", "per_page": 50}
        )
    prs = response.json()
    return [
        {
            "number": pr["number"],
            "title": pr["title"],
            "user": pr["user"]["login"],
            "url": pr["html_url"],
            "created_at": pr["created_at"]
        }
        for pr in prs if isinstance(pr, dict)
    ]


# ===== PR REVIEW =====
class PRReviewRequest(BaseModel):
    pr_url: str
    token: str = None

@app.post("/pr/review")
async def review_pr(request: PRReviewRequest):
    parts = request.pr_url.rstrip("/").split("/")
    if len(parts) < 7 or parts[5] != "pull":
        raise HTTPException(status_code=400, detail="Invalid GitHub PR URL")

    owner = parts[3]
    repo = parts[4]
    pr_number = parts[6]

    headers = {"Accept": "application/vnd.github+json"}
    if request.token:
        headers["Authorization"] = f"Bearer {request.token}"

    async with httpx.AsyncClient() as http:
        pr_response = await http.get(
            f"https://api.github.com/repos/{owner}/{repo}/pulls/{pr_number}",
            headers=headers
        )
        files_response = await http.get(
            f"https://api.github.com/repos/{owner}/{repo}/pulls/{pr_number}/files",
            headers=headers
        )

    if pr_response.status_code != 200:
        raise HTTPException(status_code=404, detail="PR not found.")

    pr_data = pr_response.json()
    files_data = files_response.json()

    # Build files summary for Claude
    files_summary = ""
    for file in files_data:
        filename = file.get("filename", "")
        patch = file.get("patch", "No diff available")
        files_summary += f"\n\n### {filename}\n```\n{patch}\n```"

    # Ask Claude for structured JSON comments
    prompt = f"""You are an expert code reviewer acting as a PR review agent.

PR Title: {pr_data.get('title')}
Author: {pr_data.get('user', {}).get('login')}
Description: {pr_data.get('body') or 'No description provided'}
Files changed: {pr_data.get('changed_files')}

Your job is to return TWO things:

1. A human-readable review in this format:
## Overall Summary
(summarize what this PR does and overall verdict)

## Key Concerns
(list the most important issues)

## File by File Review
(review each changed file)

2. A JSON array of inline comments. Return it at the END of your response, clearly marked like this:

INLINE_COMMENTS_JSON:
[
  {{
    "filename": "app.py",
    "line": 5,
    "comment": "This line has a division by zero risk."
  }},
  {{
    "filename": "utils.py",
    "line": null,
    "comment": "Overall this file needs type hints."
  }}
]

Rules for inline comments:
- Use the exact filename from the diff
- line should be the NEW line number where the issue is (from the diff)
- If you can't identify a specific line, set line to null (will become a file-level comment)
- Keep each comment short and actionable
- Return at least one comment per changed file

Here are the file changes:
{files_summary}
"""

    message = client.messages.create(
        model="claude-haiku-4-5",
        max_tokens=2048,
        messages=[{"role": "user", "content": prompt}]
    )

    response_text = message.content[0].text

    # Parse inline comments from Claude's response
    inline_comments = []
    if "INLINE_COMMENTS_JSON:" in response_text:
        try:
            json_part = response_text.split("INLINE_COMMENTS_JSON:")[1].strip()
            # Find the JSON array
            start = json_part.index("[")
            end = json_part.rindex("]") + 1
            inline_comments = json.loads(json_part[start:end])
        except Exception:
            inline_comments = []

    # Remove the JSON part from the human readable review
    review_text = response_text.split("INLINE_COMMENTS_JSON:")[0].strip()

    return {
        "pr_title": pr_data.get("title"),
        "author": pr_data.get("user", {}).get("login"),
        "changed_files": pr_data.get("changed_files"),
        "additions": pr_data.get("additions"),
        "deletions": pr_data.get("deletions"),
        "commit_sha": pr_data.get("head", {}).get("sha"),
        "review": review_text,
        "inline_comments": inline_comments
    }


# ===== POST INLINE REVIEW TO GITHUB =====
class InlineReviewRequest(BaseModel):
    repo: str
    pr_number: int
    commit_sha: str
    inline_comments: list
    token: str

@app.post("/github/review")
async def post_inline_review(request: InlineReviewRequest):
    headers = {
        "Authorization": f"Bearer {request.token}",
        "Accept": "application/vnd.github+json"
    }

    # Get the PR files to build valid line positions
    async with httpx.AsyncClient() as http:
        files_response = await http.get(
            f"https://api.github.com/repos/{request.repo}/pulls/{request.pr_number}/files",
            headers=headers
        )
    files_data = files_response.json()

    # Build a map of filename -> diff lines
    # GitHub requires "position" in the diff, not the actual line number
    file_diff_map = {}
    for f in files_data:
        filename = f.get("filename")
        patch = f.get("patch", "")
        file_diff_map[filename] = patch

    # Build GitHub review comments
    review_comments = []
    fallback_comments = []  # file level comments if line not found

    for comment in request.inline_comments:
        filename = comment.get("filename")
        line = comment.get("line")
        body = comment.get("comment")

        if not filename or not body:
            continue

        if line and filename in file_diff_map:
            # Find the position of this line in the diff
            patch = file_diff_map[filename]
            position = find_line_position(patch, line)

            if position:
                review_comments.append({
                    "path": filename,
                    "position": position,
                    "body": body
                })
            else:
                # Line not found in diff — fall back to file level
                fallback_comments.append(f"**{filename}:** {body}")
        else:
            # No line number — file level comment
            fallback_comments.append(f"**{filename}:** {body}")

    results = []

    # Post inline review if we have inline comments
    if review_comments:
        async with httpx.AsyncClient() as http:
            review_response = await http.post(
                f"https://api.github.com/repos/{request.repo}/pulls/{request.pr_number}/reviews",
                headers=headers,
                json={
                    "commit_id": request.commit_sha,
                    "body": "AI Code Review by CodeReviewAI",
                    "event": "COMMENT",
                    "comments": review_comments
                }
            )
        if review_response.status_code == 200:
            results.append({
                "type": "inline",
                "url": review_response.json().get("html_url")
            })

    # Post fallback file level comments as one comment
    if fallback_comments:
        fallback_body = "## File-level Comments\n\n" + "\n\n".join(fallback_comments)
        async with httpx.AsyncClient() as http:
            comment_response = await http.post(
                f"https://api.github.com/repos/{request.repo}/issues/{request.pr_number}/comments",
                headers=headers,
                json={"body": fallback_body}
            )
        if comment_response.status_code == 201:
            results.append({
                "type": "file_level",
                "url": comment_response.json().get("html_url")
            })

    if not results:
        raise HTTPException(status_code=400, detail="Failed to post any comments")

    return {"success": True, "results": results}


def find_line_position(patch: str, target_line: int) -> int:
    """
    Convert a file line number to a diff position.
    GitHub requires position in the diff, not the actual line number.
    Position 1 = first line of the diff hunk.
    """
    if not patch:
        return None

    position = 0
    current_line = 0

    for line in patch.split("\n"):
        if line.startswith("@@"):
            # Parse the hunk header e.g. @@ -2,6 +2,8 @@
            try:
                new_start = int(line.split("+")[1].split(",")[0])
                current_line = new_start - 1
            except Exception:
                pass
            position += 1
        elif line.startswith("-"):
            # Deleted line — don't increment new file line
            position += 1
        elif line.startswith("+") or not line.startswith("\\"):
            current_line += 1
            position += 1
            if current_line == target_line:
                return position

    return None


# ===== POST SIMPLE PR COMMENT =====
class PRCommentRequest(BaseModel):
    repo: str
    pr_number: int
    body: str
    token: str

@app.post("/github/comment")
async def post_pr_comment(request: PRCommentRequest):
    async with httpx.AsyncClient() as http:
        response = await http.post(
            f"https://api.github.com/repos/{request.repo}/issues/{request.pr_number}/comments",
            headers={
                "Authorization": f"Bearer {request.token}",
                "Accept": "application/vnd.github+json"
            },
            json={"body": request.body}
        )
    if response.status_code != 201:
        raise HTTPException(status_code=response.status_code, detail="Failed to post comment")
    return {"success": True, "comment_url": response.json().get("html_url")}