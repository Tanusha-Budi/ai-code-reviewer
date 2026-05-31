# CodeReviewAI 🤖

An AI-powered code review and PR review agent built with React, FastAPI, and Claude AI.

## Features
- 📝 **Code Review** — paste any code and get instant AI feedback
- 🐙 **PR Review Agent** — connect GitHub, select a repo and PR, get inline comments
- 💬 **Post to GitHub** — post AI review comments directly to your PR
- 🔐 **GitHub OAuth** — secure login with your GitHub account

## Tech Stack
- **Frontend** — React + Vite
- **Backend** — Python + FastAPI
- **AI** — Anthropic Claude API
- **Auth** — GitHub OAuth

## Getting Started

### Backend
```bash
cd backend
pip3 install fastapi uvicorn anthropic python-dotenv httpx
python3 -m uvicorn main:app --reload
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```