import duckdb

path = "ml/data/external/data/fragmentation-events.parquet"
con = duckdb.connect()

print("DATASET ROW COUNT:")
print(con.execute("SELECT COUNT(*) FROM read_parquet(?)", [path]).fetchall())

print("\nCOLUMN INFORMATION:")
print(con.execute("DESCRIBE SELECT * FROM read_parquet(?)", [path]).fetchdf().to_string(index=False))

print("\nFIRST 5 RECORDS:")
print(con.execute("SELECT * FROM read_parquet(?) LIMIT 5", [path]).fetchdf().to_string(index=False))

print("\nMISSING VALUES:")
df = con.execute("SELECT * FROM read_parquet(?)", [path]).fetchdf()
print(df.isnull().sum().to_string())
