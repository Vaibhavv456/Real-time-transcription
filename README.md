# Real-Time Multilingual Transcription App

A full-stack web application for real-time speech-to-text transcription supporting Hindi, English, and code-switched speech (mixing both languages naturally in one sentence).

## Features
- Real-time streaming transcription via WebSocket
- Hindi + English code-switching support (powered by Gemini Live API)
- Transcription history dashboard with search
- Full CRUD (create via recording, view, edit, delete)
- No login required — anonymous, browser-scoped history

## Tech Stack
- **Frontend:** React, TypeScript, Vite, TailwindCSS
- **Backend:** Django, Django Channels, Daphne (ASGI/WebSocket)
- **Database:** PostgreSQL (production), SQLite (local dev)
- **STT:** Google Gemini Live API (`gemini-3.5-transcribe-live`)

## Project Structure

    real-time-transcription/
    ├── frontend/     # React + Vite app
    └── backend/      # Django + Channels backend

## Local Development Setup

See `backend/.env.example` and `frontend/.env.example` for required environment variables.

### Backend

    cd backend
    python -m venv venv
    venv\Scripts\activate
    pip install -r requirements.txt
    python manage.py migrate
    daphne -b 127.0.0.1 -p 8000 config.asgi:application

### Frontend

    cd frontend
    npm install
    npm run dev