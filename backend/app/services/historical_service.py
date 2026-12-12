from pathlib import Path
import duckdb


DATASET_PATH = (
    Path(__file__).resolve().parents[3]
    / "ml"
    / "data"
    / "external"
    / "data"
    / "fragmentation-events.parquet"
)


def _connect():
    if not DATASET_PATH.exists():
        raise FileNotFoundError(
            f"Historical dataset not found: {DATASET_PATH}"
        )

    connection = duckdb.connect(database=":memory:")
    safe_path = str(DATASET_PATH).replace("'", "''")
    connection.execute(
        f"CREATE VIEW historical_events AS "
        f"SELECT * FROM read_parquet('{safe_path}')"
    )
    return connection


def get_historical_summary():
    with _connect() as connection:
        row = connection.execute("""
            SELECT
                COUNT(*) AS total_records,
                SUM(debris_cataloged) AS total_catalogued,
                SUM(debris_on_orbit) AS total_on_orbit,
                SUM(debris_decayed) AS total_decayed,
                COUNT(DISTINCT parent_object_id) AS unique_parent_objects
            FROM historical_events
        """).fetchone()

        return {
            "total_records": row[0],
            "total_catalogued": row[1],
            "total_on_orbit": row[2],
            "total_decayed": row[3],
            "unique_parent_objects": row[4],
        }


def get_top_fragmentation_records(limit=10):
    with _connect() as connection:
        rows = connection.execute("""
            SELECT
                parent_object_id,
                parent_norad_id,
                parent_name,
                launch_year,
                debris_cataloged,
                debris_on_orbit,
                debris_decayed,
                orbit_type
            FROM historical_events
            ORDER BY debris_cataloged DESC
            LIMIT ?
        """, [limit]).fetchall()

        columns = [
            "parent_object_id",
            "parent_norad_id",
            "parent_name",
            "launch_year",
            "debris_cataloged",
            "debris_on_orbit",
            "debris_decayed",
            "orbit_type",
        ]

        return [dict(zip(columns, row)) for row in rows]


def get_orbit_distribution():
    with _connect() as connection:
        rows = connection.execute("""
            SELECT
                COALESCE(orbit_type, 'Unknown') AS orbit_type,
                COUNT(*) AS record_count
            FROM historical_events
            GROUP BY orbit_type
            ORDER BY record_count DESC
        """).fetchall()

        return [
            {"orbit_type": row[0], "record_count": row[1]}
            for row in rows
        ]


def get_launch_year_distribution():
    with _connect() as connection:
        rows = connection.execute("""
            SELECT
                launch_year,
                COUNT(*) AS record_count
            FROM historical_events
            WHERE launch_year IS NOT NULL
            GROUP BY launch_year
            ORDER BY launch_year
        """).fetchall()

        return [
            {"launch_year": row[0], "record_count": row[1]}
            for row in rows
        ]


def search_historical_records(search="", limit=50):
    with _connect() as connection:
        search_pattern = f"%{search}%"

        rows = connection.execute("""
            SELECT
                parent_object_id,
                parent_norad_id,
                parent_name,
                parent_object_type,
                country_code,
                launch_date,
                launch_year,
                launch_site,
                debris_cataloged,
                debris_on_orbit,
                debris_decayed,
                decay_pct,
                altitude_km,
                inclination_deg,
                orbit_type
            FROM historical_events
            WHERE
                parent_name ILIKE ?
                OR CAST(parent_norad_id AS VARCHAR) ILIKE ?
                OR parent_object_id ILIKE ?
            ORDER BY debris_cataloged DESC
            LIMIT ?
        """, [
            search_pattern,
            search_pattern,
            search_pattern,
            limit
        ]).fetchall()

        columns = [
            "parent_object_id",
            "parent_norad_id",
            "parent_name",
            "parent_object_type",
            "country_code",
            "launch_date",
            "launch_year",
            "launch_site",
            "debris_cataloged",
            "debris_on_orbit",
            "debris_decayed",
            "decay_pct",
            "altitude_km",
            "inclination_deg",
            "orbit_type",
        ]

        return [dict(zip(columns, row)) for row in rows]


def get_historical_analytics():
    return {
        "summary": get_historical_summary(),
        "top_records": get_top_fragmentation_records(),
        "orbit_distribution": get_orbit_distribution(),
        "launch_year_distribution": get_launch_year_distribution(),
    }
