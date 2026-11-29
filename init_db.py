"""Initialize the FC Barcelona 2014-15 PostgreSQL database (schema + seed + routines)."""
import os
from pathlib import Path
from dotenv import load_dotenv
import psycopg2

load_dotenv()

def main():
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise SystemExit("ERROR: Set DATABASE_URL in .env first (see .env.example).")

    sql_file = Path(__file__).parent / "sql" / "fcb_init_postgresql.sql"
    sql_text = sql_file.read_text(encoding="utf-8")

    conn = psycopg2.connect(db_url)
    conn.autocommit = True
    with conn.cursor() as cur:
        cur.execute(sql_text)
    conn.close()
    print("SUCCESS: FC Barcelona 2014-15 PostgreSQL database initialized cleanly!")

if __name__ == "__main__":
    main()
