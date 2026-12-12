import duckdb

path = "ml/data/external/data/fragmentation-events.parquet"
con = duckdb.connect()

print("\n===== DATA QUALITY REPORT =====")

print("\n1. UNIQUE PARENT OBJECTS")
print(con.execute("""
SELECT COUNT(DISTINCT parent_object_id)
FROM read_parquet(?)
""", [path]).fetchone())

print("\n2. DEBRIS TOTALS")
print(con.execute("""
SELECT
    SUM(debris_cataloged),
    SUM(debris_on_orbit),
    SUM(debris_decayed)
FROM read_parquet(?)
""", [path]).fetchone())

print("\n3. TOP 10 FRAGMENTATION EVENTS")
print(con.execute("""
SELECT parent_name, launch_year, debris_cataloged,
       debris_on_orbit, debris_decayed
FROM read_parquet(?)
ORDER BY debris_cataloged DESC
LIMIT 10
""", [path]).df().to_string(index=False))

print("\n4. ORBIT TYPE DISTRIBUTION")
print(con.execute("""
SELECT orbit_type, COUNT(*) AS records
FROM read_parquet(?)
GROUP BY orbit_type
ORDER BY records DESC
""", [path]).df().to_string(index=False))

print("\n5. MISSING VALUE COUNTS")
df = con.execute("SELECT * FROM read_parquet(?)", [path]).df()
print(df.isnull().sum().to_string())

print("\n===== REPORT COMPLETE =====")
