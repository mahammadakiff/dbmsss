# FC Barcelona 2014–15 Sports Club Management System (FastAPI + PostgreSQL + Web UI)

Full-stack web application and REST API built on top of the **IS 305 Database Fundamentals** PostgreSQL database.

## Features Connected Directly to Your SQL Objects
- **Overview & Analytics**: `DENSE_RANK()` goal scorer leaderboard, `GROUP BY` competition summary, and live `fn_player_goals(player_id)` function tester.
- **Squad Roster**: Searchable & position-filterable 25-man squad powered by **`v_player_stats`**.
- **Matches**: 3-table `INNER JOIN` match log (`matches`, `competitions`, `opponents`).
- **Contracts, Raise & Live Audit**:
  - Executes **`CALL sp_give_raise(member_id, pct)`**, which fires **`trg_wage_log`** (`AFTER UPDATE OF weekly_wage_eur`) and writes live rows into **`contract_audit`**.
  - Executes an atomic **`BEGIN -> UPDATE RENEWED -> INSERT ACTIVE -> COMMIT`** contract renewal transaction.
- **Coaching Hierarchy**: **`WITH RECURSIVE staff_tree`** 3-level coaching tree under Luis Enrique.
- **Medical Bay**: 3-table injury & recovery log (`medical_records`, `club_members`, `medical_staff`).
- **Interactive Swagger API Docs**: Available automatically at `http://127.0.0.1:8000/docs`.

---

## Quick Start (3 Steps)

### 1. Install dependencies
```bash
pip install -r requirements.txt
```

### 2. Connect to PostgreSQL (Local pgAdmin/psql OR Neon/Supabase)
Copy `.env.example` to `.env` and put your PostgreSQL connection string inside:
```bash
cp .env.example .env
# Edit .env -> DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/fcb_club
```
Create the empty database once in pgAdmin/psql (`CREATE DATABASE fcb_club;`), then initialize all 13 tables, seed data, views, functions, procedures, and triggers:
```bash
python init_db.py
```

*(Note: If you run the app without setting `.env`, it automatically launches in **Demo Mode (SQLite)** so you can preview the full UI immediately before connecting PostgreSQL.)*

### 3. Run the Backend + Frontend Server
```bash
uvicorn app.main:app --reload
```
Open in your browser:
- **Web Dashboard:** `http://127.0.0.1:8000/`
- **Swagger REST API Docs:** `http://127.0.0.1:8000/docs`
