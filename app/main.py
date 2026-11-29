"""FC Barcelona 2014-15 Sports Club Management System — FastAPI Backend + Web UI."""
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.db import db

app = FastAPI(
    title="FC Barcelona 2014-15 Sports Club Management API",
    description="IS 305 Database Fundamentals — Full-stack PostgreSQL + FastAPI Dashboard",
    version="1.0.0",
)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


class RaiseRequest(BaseModel):
    member_id: int = Field(..., ge=1, description="Club member ID (e.g. 21 for Luis Suarez)")
    pct: float = Field(..., gt=0, le=50, description="Raise percentage (0 < pct <= 50)")


class RenewRequest(BaseModel):
    member_id: int = Field(..., ge=1)
    new_weekly_wage_eur: float = Field(..., gt=0)
    end_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$", examples=["2018-06-30"])
    release_clause_eur: Optional[float] = Field(None, ge=0)


@app.get("/", include_in_schema=False)
def serve_index():
    return FileResponse(str(STATIC_DIR / "index.html"))


@app.get("/api/health")
def health():
    counts = db.query("""
        SELECT
            (SELECT COUNT(*) FROM club_members)      AS members,
            (SELECT COUNT(*) FROM players)           AS players,
            (SELECT COUNT(*) FROM matches)           AS matches,
            (SELECT COUNT(*) FROM match_appearances) AS appearances,
            (SELECT COALESCE(SUM(barca_goals), 0) FROM matches) AS goals_scored,
            (SELECT COUNT(*) FROM contract_audit)    AS audit_events
    """)[0]
    return {"status": "ok", "db_mode": db.mode, "counts": counts}


@app.get("/api/players")
def list_players(
    position: str = Query("ALL", description="ALL, GK, DF, MF, or FW"),
    search: str = Query("", description="Filter by player name or nationality"),
):
    sql = """
        SELECT cm.member_id,
               p.shirt_number,
               cm.full_name,
               cm.nationality,
               cm.date_of_birth,
               p.position_group,
               p.specific_position,
               p.preferred_foot,
               p.is_youth_graduate,
               p.captaincy_rank,
               c.weekly_wage_eur,
               vs.matches,
               vs.goals,
               vs.assists,
               vs.avg_rating
        FROM players p
        JOIN club_members cm ON cm.member_id = p.player_id
        LEFT JOIN contracts c ON c.member_id = cm.member_id AND c.contract_status = 'ACTIVE'
        LEFT JOIN v_player_stats vs ON vs.player_id = p.player_id
        WHERE 1=1
    """
    params = []
    if position.upper() in {"GK", "DF", "MF", "FW"}:
        sql += " AND p.position_group = %s"
        params.append(position.upper())
    if search.strip():
        sql += " AND (LOWER(cm.full_name) LIKE %s OR LOWER(cm.nationality) LIKE %s)"
        like = f"%{search.strip().lower()}%"
        params.extend([like, like])
    sql += " ORDER BY p.shirt_number;"
    return db.query(sql, tuple(params))


@app.get("/api/players/{player_id}/goals")
def get_player_goals(player_id: int):
    info = db.query("SELECT member_id, full_name FROM club_members WHERE member_id = %s;", (player_id,))
    if not info:
        raise HTTPException(status_code=404, detail="Player not found")
    return {
        "player_id": player_id,
        "full_name": info[0]["full_name"],
        "total_goals": db.player_goals(player_id),
        "source": "fn_player_goals(p_player_id)",
    }


@app.get("/api/analytics/leaderboard")
def analytics_leaderboard():
    scorers = db.query("""
        SELECT cm.member_id,
               cm.full_name,
               p.position_group,
               SUM(ma.goals)   AS total_goals,
               SUM(ma.assists) AS total_assists,
               DENSE_RANK() OVER (ORDER BY SUM(ma.goals) DESC) AS goal_rank
        FROM match_appearances ma
        JOIN club_members cm ON cm.member_id = ma.player_id
        JOIN players p       ON p.player_id  = ma.player_id
        GROUP BY cm.member_id, cm.full_name, p.position_group
        HAVING SUM(ma.goals) > 0
        ORDER BY goal_rank, cm.full_name;
    """)
    competitions = db.query("""
        SELECT c.competition_name,
               c.final_outcome,
               COUNT(*)           AS matches,
               SUM(m.barca_goals) AS goals_for,
               SUM(m.opponent_goals) AS goals_against,
               ROUND(AVG(m.attendance)) AS avg_attendance
        FROM matches m
        JOIN competitions c ON c.competition_id = m.competition_id
        GROUP BY c.competition_name, c.final_outcome
        ORDER BY goals_for DESC;
    """)
    return {"scorers": scorers, "competitions": competitions}


@app.get("/api/matches")
def list_matches(competition: str = Query("ALL")):
    sql = """
        SELECT m.match_id,
               m.match_date,
               c.competition_name,
               m.round_stage,
               o.club_name AS opponent,
               m.venue_type,
               m.stadium_name,
               m.barca_goals,
               m.opponent_goals,
               m.attendance,
               CASE
                   WHEN m.barca_goals > m.opponent_goals THEN 'W'
                   WHEN m.barca_goals = m.opponent_goals THEN 'D'
                   ELSE 'L'
               END AS result
        FROM matches m
        JOIN competitions c ON c.competition_id = m.competition_id
        JOIN opponents o    ON o.opponent_id    = m.opponent_id
    """
    params = []
    if competition != "ALL":
        sql += " WHERE c.competition_name = %s"
        params.append(competition)
    sql += " ORDER BY m.match_date;"
    return db.query(sql, tuple(params))


@app.get("/api/staff/hierarchy")
def staff_hierarchy():
    return db.query("""
        WITH RECURSIVE staff_tree AS (
            SELECT ts.staff_id, cm.full_name, ts.role_title, ts.uefa_license,
                   ts.reports_to_id, 1 AS level
            FROM technical_staff ts
            JOIN club_members cm ON cm.member_id = ts.staff_id
            WHERE ts.reports_to_id IS NULL
            UNION ALL
            SELECT ts.staff_id, cm.full_name, ts.role_title, ts.uefa_license,
                   ts.reports_to_id, st.level + 1
            FROM technical_staff ts
            JOIN club_members cm ON cm.member_id = ts.staff_id
            JOIN staff_tree st   ON st.staff_id  = ts.reports_to_id
        )
        SELECT level, staff_id, full_name, role_title, uefa_license, reports_to_id
        FROM staff_tree
        ORDER BY level, staff_id;
    """)


@app.get("/api/contracts")
def list_contracts():
    rows = db.query("""
        SELECT c.contract_id,
               cm.member_id,
               cm.full_name,
               cm.member_type,
               c.start_date,
               c.end_date,
               c.weekly_wage_eur,
               c.release_clause_eur,
               c.contract_status
        FROM contracts c
        JOIN club_members cm ON cm.member_id = c.member_id
        ORDER BY (c.contract_status = 'ACTIVE') DESC, c.weekly_wage_eur DESC;
    """)
    avg_row = db.query(
        "SELECT ROUND(AVG(weekly_wage_eur), 2) AS avg_wage FROM contracts WHERE contract_status = 'ACTIVE';"
    )[0]
    return {"avg_active_wage": avg_row["avg_wage"], "contracts": rows}


@app.post("/api/contracts/raise")
def give_raise(payload: RaiseRequest):
    try:
        updated = db.give_raise(payload.member_id, payload.pct)
        return {
            "message": f"Applied +{payload.pct}% raise via sp_give_raise() — trg_wage_log recorded the audit event.",
            "updated": updated,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/contracts/renew")
def renew_contract(payload: RenewRequest):
    try:
        res = db.renew_contract(
            payload.member_id,
            payload.new_weekly_wage_eur,
            payload.end_date,
            payload.release_clause_eur,
        )
        return {
            "message": "Contract renewed atomically (BEGIN -> UPDATE RENEWED -> INSERT ACTIVE -> COMMIT).",
            "new_contract": res,
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/audit")
def list_audit():
    return db.query("""
        SELECT ca.audit_id,
               ca.contract_id,
               ca.member_id,
               cm.full_name,
               ca.operation_type,
               ca.old_weekly_wage_eur,
               ca.new_weekly_wage_eur,
               ca.changed_at,
               ca.changed_by
        FROM contract_audit ca
        LEFT JOIN club_members cm ON cm.member_id = ca.member_id
        ORDER BY ca.audit_id DESC;
    """)


@app.get("/api/medical")
def list_medical():
    return db.query("""
        SELECT mr.record_id,
               p_cm.full_name  AS player_name,
               m_cm.full_name  AS doctor_name,
               ms.specialization,
               mr.injury_type,
               mr.severity,
               mr.diagnosis_date,
               mr.expected_return_date,
               mr.actual_return_date,
               mr.recovery_status
        FROM medical_records mr
        JOIN club_members p_cm ON p_cm.member_id = mr.player_id
        JOIN club_members m_cm ON m_cm.member_id = mr.med_staff_id
        JOIN medical_staff ms  ON ms.med_staff_id = mr.med_staff_id
        ORDER BY mr.diagnosis_date DESC;
    """)
